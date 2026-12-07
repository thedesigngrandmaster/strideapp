package app

import (
	"context"
	"fmt"
	"io"
	"log/slog"
	"mime"
	"net"
	"net/http"
	"net/url"
	"strings"
	"time"
)

// Public file hosts can be fetched without a Stride Cloud session so a
// local-only student can still import a shared Drive or Dropbox file. Any
// other host requires a signed-in account, which keeps the endpoint from
// becoming a general-purpose open proxy.
var publicFileHosts = map[string]struct{}{
	"drive.google.com":             {},
	"docs.google.com":              {},
	"drive.usercontent.google.com": {},
	"www.dropbox.com":              {},
	"dropbox.com":                  {},
	"dl.dropboxusercontent.com":    {},
	"1drv.ms":                      {},
	"onedrive.live.com":            {},
}

var linkFetchClient = newSafeLinkClient()

func newSafeLinkClient() *http.Client {
	dialer := &net.Dialer{Timeout: 10 * time.Second, KeepAlive: 30 * time.Second}
	transport := &http.Transport{
		Proxy:                 http.ProxyFromEnvironment,
		TLSHandshakeTimeout:   10 * time.Second,
		ResponseHeaderTimeout: 20 * time.Second,
		DialContext: func(ctx context.Context, network, address string) (net.Conn, error) {
			host, port, err := net.SplitHostPort(address)
			if err != nil {
				return nil, err
			}
			ips, err := net.DefaultResolver.LookupIPAddr(ctx, host)
			if err != nil {
				return nil, err
			}
			var lastErr error
			for _, resolved := range ips {
				if isPrivateIP(resolved.IP) {
					lastErr = fmt.Errorf("private network address")
					continue
				}
				connection, err := dialer.DialContext(ctx, network, net.JoinHostPort(resolved.IP.String(), port))
				if err == nil {
					return connection, nil
				}
				lastErr = err
			}
			if lastErr == nil {
				lastErr = fmt.Errorf("no public address")
			}
			return nil, lastErr
		},
	}

	return &http.Client{
		Transport: transport,
		Timeout:   45 * time.Second,
		CheckRedirect: func(req *http.Request, via []*http.Request) error {
			if len(via) >= 8 {
				return fmt.Errorf("too many redirects")
			}
			if req.URL.Scheme != "http" && req.URL.Scheme != "https" {
				return fmt.Errorf("unsupported redirect")
			}
			return nil
		},
	}
}

func isPrivateIP(ip net.IP) bool {
	if ip == nil || ip.IsUnspecified() || ip.IsLoopback() || ip.IsPrivate() ||
		ip.IsLinkLocalUnicast() || ip.IsLinkLocalMulticast() || ip.IsMulticast() {
		return true
	}
	// 100.64.0.0/10 (carrier-grade NAT) is not covered by IsPrivate.
	if ip4 := ip.To4(); ip4 != nil && ip4[0] == 100 && ip4[1] >= 64 && ip4[1] <= 127 {
		return true
	}
	return false
}

func isPrivateHostname(host string) bool {
	host = strings.ToLower(strings.TrimSuffix(host, "."))
	if host == "localhost" || strings.HasSuffix(host, ".localhost") || strings.HasSuffix(host, ".local") {
		return true
	}
	if ip := net.ParseIP(host); ip != nil {
		return isPrivateIP(ip)
	}
	return false
}

func isPublicFileHost(host string) bool {
	_, ok := publicFileHosts[strings.ToLower(strings.TrimSuffix(host, "."))]
	return ok
}

// GET /v1/links/fetch?url=...
// Streams a public file through the API so the browser is not blocked by
// Google Drive's missing CORS headers. The server resolves and dials only
// public addresses and caps the response size.
func (s *Server) handleLinkFetch(w http.ResponseWriter, r *http.Request) {
	raw := strings.TrimSpace(r.URL.Query().Get("url"))
	target, err := url.Parse(raw)
	if err != nil || target.Host == "" || (target.Scheme != "http" && target.Scheme != "https") {
		writeError(w, http.StatusBadRequest, "Enter a complete http or https link")
		return
	}
	if isPrivateHostname(target.Hostname()) {
		writeError(w, http.StatusBadRequest, "Private network links are not allowed")
		return
	}
	if _, signedIn := r.Context().Value(userContextKey).(User); !signedIn && !isPublicFileHost(target.Hostname()) {
		writeError(w, http.StatusUnauthorized, "Sign in to Stride Cloud to import links from this host")
		return
	}

	request, err := http.NewRequestWithContext(r.Context(), http.MethodGet, target.String(), nil)
	if err != nil {
		writeError(w, http.StatusBadRequest, "That link could not be opened")
		return
	}
	request.Header.Set("Accept", "*/*")
	request.Header.Set("User-Agent", "StrideApp/"+Version+" link-reader")
	response, err := linkFetchClient.Do(request)
	if err != nil {
		s.logger.Warn("link fetch failed", "host", target.Hostname(), "error", err)
		writeError(w, http.StatusBadGateway, "Could not download that link. Make sure the file is public.")
		return
	}
	defer response.Body.Close()

	if response.StatusCode >= 400 {
		writeError(w, http.StatusBadGateway, fmt.Sprintf("The link returned %d. Check that it is public.", response.StatusCode))
		return
	}
	if response.ContentLength > s.config.DriveMaxBytes {
		writeError(w, http.StatusRequestEntityTooLarge, "That link is larger than 30 MB. Try a smaller file.")
		return
	}
	payload, err := io.ReadAll(io.LimitReader(response.Body, s.config.DriveMaxBytes+1))
	if err != nil {
		writeError(w, http.StatusBadGateway, "Could not read that link")
		return
	}
	if int64(len(payload)) > s.config.DriveMaxBytes {
		writeError(w, http.StatusRequestEntityTooLarge, "That link is larger than 30 MB. Try a smaller file.")
		return
	}

	contentType := response.Header.Get("Content-Type")
	if contentType == "" {
		contentType = "application/octet-stream"
	}
	w.Header().Set("Content-Type", contentType)
	w.Header().Set("Cache-Control", "no-store")
	if disposition := response.Header.Get("Content-Disposition"); disposition != "" {
		if _, _, err := mime.ParseMediaType(disposition); err == nil {
			w.Header().Set("Content-Disposition", disposition)
		}
	}
	w.WriteHeader(http.StatusOK)
	if _, err := w.Write(payload); err != nil {
		slog.Debug("write link payload", "error", err)
	}
}
