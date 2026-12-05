package app

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
	"time"
)

const folderMimeType = "application/vnd.google-apps.folder"

var googleExportMimes = map[string]string{
	"application/vnd.google-apps.document":     "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
	"application/vnd.google-apps.spreadsheet":  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
	"application/vnd.google-apps.presentation": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
}

var exportExtensions = map[string]string{
	"application/vnd.google-apps.document":     ".docx",
	"application/vnd.google-apps.spreadsheet":  ".xlsx",
	"application/vnd.google-apps.presentation": ".pptx",
}

type DriveFile struct {
	ID           string `json:"id"`
	Name         string `json:"name"`
	MimeType     string `json:"mimeType"`
	Size         string `json:"size,omitempty"`
	ModifiedTime string `json:"modifiedTime"`
	WebViewLink  string `json:"webViewLink,omitempty"`
	IconLink     string `json:"iconLink,omitempty"`
	MD5Checksum  string `json:"md5Checksum,omitempty"`
}

type DriveList struct {
	Files         []DriveFile `json:"files"`
	NextPageToken string      `json:"nextPageToken,omitempty"`
}

type DriveDownload struct {
	Body        io.ReadCloser
	Filename    string
	MimeType    string
	DriveMime   string
	WebViewLink string
}

type DriveService struct {
	google *GoogleService
	client *http.Client
	max    int64
}

type DriveError struct {
	Status  int
	Message string
}

func (e *DriveError) Error() string { return e.Message }

func NewDriveService(google *GoogleService, maxBytes int64) *DriveService {
	return &DriveService{
		google: google,
		client: &http.Client{Timeout: 2 * time.Minute},
		max:    maxBytes,
	}
}

const driveFileFields = "id,name,mimeType,size,modifiedTime,webViewLink,iconLink,md5Checksum"

func (d *DriveService) ListFolder(ctx context.Context, userID, folderID, pageToken string) (DriveList, error) {
	if !validDriveID(folderID) {
		return DriveList{}, &DriveError{Status: http.StatusBadRequest, Message: "Invalid Drive folder ID"}
	}
	token, err := d.google.AccessToken(ctx, userID)
	if err != nil {
		return DriveList{}, &DriveError{Status: http.StatusUnauthorized, Message: err.Error()}
	}

	params := url.Values{
		"q":                         {fmt.Sprintf("'%s' in parents and trashed = false", escapeDriveQuery(folderID))},
		"fields":                    {"nextPageToken,files(" + driveFileFields + ")"},
		"pageSize":                  {"200"},
		"orderBy":                   {"folder,name_natural"},
		"supportsAllDrives":         {"true"},
		"includeItemsFromAllDrives": {"true"},
	}
	if pageToken != "" {
		params.Set("pageToken", pageToken)
	}

	body, status, err := d.getJSON(ctx, token, "https://www.googleapis.com/drive/v3/files?"+params.Encode())
	if err != nil {
		return DriveList{}, err
	}
	if status >= 400 {
		return DriveList{}, driveHTTPError(status, body)
	}
	var payload DriveList
	if err := json.Unmarshal(body, &payload); err != nil {
		return DriveList{}, fmt.Errorf("decode Drive file list: %w", err)
	}
	if payload.Files == nil {
		payload.Files = []DriveFile{}
	}
	return payload, nil
}

func (d *DriveService) GetFile(ctx context.Context, userID, fileID string) (DriveFile, error) {
	if !validDriveID(fileID) {
		return DriveFile{}, &DriveError{Status: http.StatusBadRequest, Message: "Invalid Drive file ID"}
	}
	token, err := d.google.AccessToken(ctx, userID)
	if err != nil {
		return DriveFile{}, &DriveError{Status: http.StatusUnauthorized, Message: err.Error()}
	}
	params := url.Values{
		"fields":            {driveFileFields},
		"supportsAllDrives": {"true"},
	}
	body, status, err := d.getJSON(ctx, token,
		"https://www.googleapis.com/drive/v3/files/"+url.PathEscape(fileID)+"?"+params.Encode())
	if err != nil {
		return DriveFile{}, err
	}
	if status >= 400 {
		return DriveFile{}, driveHTTPError(status, body)
	}
	var file DriveFile
	if err := json.Unmarshal(body, &file); err != nil {
		return DriveFile{}, fmt.Errorf("decode Drive file: %w", err)
	}
	return file, nil
}

func (d *DriveService) Download(ctx context.Context, userID, fileID string) (DriveDownload, error) {
	file, err := d.GetFile(ctx, userID, fileID)
	if err != nil {
		return DriveDownload{}, err
	}
	if file.MimeType == folderMimeType {
		return DriveDownload{}, &DriveError{Status: http.StatusBadRequest, Message: "That Drive item is a folder"}
	}
	if file.Size != "" {
		if size, parseErr := parsePositiveInt(file.Size); parseErr == nil && size > d.max {
			return DriveDownload{}, &DriveError{
				Status:  http.StatusRequestEntityTooLarge,
				Message: fmt.Sprintf("That Drive file is larger than %d MB", d.max/(1024*1024)),
			}
		}
	}

	token, err := d.google.AccessToken(ctx, userID)
	if err != nil {
		return DriveDownload{}, &DriveError{Status: http.StatusUnauthorized, Message: err.Error()}
	}

	endpoint := "https://www.googleapis.com/drive/v3/files/" + url.PathEscape(fileID) + "?alt=media&supportsAllDrives=true"
	filename := file.Name
	driveMime := file.MimeType
	if exportMime, ok := googleExportMimes[file.MimeType]; ok {
		endpoint = "https://www.googleapis.com/drive/v3/files/" + url.PathEscape(fileID) +
			"/export?mimeType=" + url.QueryEscape(exportMime)
		filename += exportExtensions[file.MimeType]
		driveMime = exportMime
	} else {
		filename = ensureDriveExtension(filename, file.MimeType)
	}

	request, err := http.NewRequestWithContext(ctx, http.MethodGet, endpoint, nil)
	if err != nil {
		return DriveDownload{}, err
	}
	request.Header.Set("Authorization", "Bearer "+token)
	response, err := d.client.Do(request)
	if err != nil {
		return DriveDownload{}, &DriveError{Status: http.StatusBadGateway, Message: "Could not download that Drive file"}
	}
	if response.StatusCode >= 400 {
		defer response.Body.Close()
		body, _ := io.ReadAll(io.LimitReader(response.Body, 1<<20))
		return DriveDownload{}, driveHTTPError(response.StatusCode, body)
	}
	if length := response.ContentLength; length > d.max {
		_ = response.Body.Close()
		return DriveDownload{}, &DriveError{Status: http.StatusRequestEntityTooLarge, Message: "That Drive file is larger than the import limit"}
	}

	contentType := response.Header.Get("Content-Type")
	if contentType == "" || contentType == "application/octet-stream" {
		contentType = driveMime
	}
	return DriveDownload{
		Body:        response.Body,
		Filename:    filename,
		MimeType:    contentType,
		DriveMime:   file.MimeType,
		WebViewLink: file.WebViewLink,
	}, nil
}

func (d *DriveService) getJSON(ctx context.Context, token, endpoint string) ([]byte, int, error) {
	request, err := http.NewRequestWithContext(ctx, http.MethodGet, endpoint, nil)
	if err != nil {
		return nil, 0, err
	}
	request.Header.Set("Authorization", "Bearer "+token)
	response, err := d.client.Do(request)
	if err != nil {
		return nil, 0, &DriveError{Status: http.StatusBadGateway, Message: "Could not reach Google Drive"}
	}
	defer response.Body.Close()
	body, err := io.ReadAll(io.LimitReader(response.Body, 8<<20))
	if err != nil {
		return nil, 0, err
	}
	return body, response.StatusCode, nil
}

func driveHTTPError(status int, body []byte) error {
	message := fmt.Sprintf("Google Drive returned %d", status)
	var payload struct {
		Error struct {
			Message string `json:"message"`
		} `json:"error"`
	}
	if json.Unmarshal(body, &payload) == nil && payload.Error.Message != "" {
		message = payload.Error.Message
	}
	switch status {
	case http.StatusUnauthorized:
		message = "Google Drive access expired. Reconnect Google Drive."
	case http.StatusForbidden:
		if strings.Contains(strings.ToLower(message), "disabled") {
			message = "The Google Drive API is not enabled for this OAuth project."
		}
	}
	return &DriveError{Status: status, Message: message}
}

func validDriveID(value string) bool {
	if len(value) < 8 || len(value) > 256 {
		return false
	}
	for _, char := range value {
		if char >= 'a' && char <= 'z' || char >= 'A' && char <= 'Z' ||
			char >= '0' && char <= '9' || char == '-' || char == '_' {
			continue
		}
		return false
	}
	return true
}

func escapeDriveQuery(value string) string {
	return strings.ReplaceAll(strings.ReplaceAll(value, `\`, `\\`), `'`, `\'`)
}

func parsePositiveInt(value string) (int64, error) {
	var result int64
	_, err := fmt.Sscanf(value, "%d", &result)
	return result, err
}

func ensureDriveExtension(name, mimeType string) string {
	lower := strings.ToLower(name)
	for _, extension := range []string{".pdf", ".docx", ".pptx", ".xlsx", ".txt", ".md", ".csv", ".json", ".html", ".htm"} {
		if strings.HasSuffix(lower, extension) {
			return name
		}
	}
	switch mimeType {
	case "application/pdf":
		return name + ".pdf"
	case "text/plain":
		return name + ".txt"
	case "text/markdown":
		return name + ".md"
	case "text/csv":
		return name + ".csv"
	case "application/json":
		return name + ".json"
	case "text/html":
		return name + ".html"
	}
	return name
}

func IsDriveAuthError(err error) bool {
	var driveErr *DriveError
	return errors.As(err, &driveErr) && driveErr.Status == http.StatusUnauthorized
}
