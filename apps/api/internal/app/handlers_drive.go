package app

import (
	"encoding/json"
	"errors"
	"io"
	"mime"
	"net/http"
	"net/url"
	"strconv"
	"time"
)

func (s *Server) handleDriveStatus(w http.ResponseWriter, r *http.Request) {
	user, ok := s.requireUser(w, r)
	if !ok {
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"connected": s.google.DriveConnected(r.Context(), user.ID),
		"version":   Version,
	})
}

func (s *Server) handleDriveList(w http.ResponseWriter, r *http.Request) {
	user, ok := s.requireUser(w, r)
	if !ok {
		return
	}
	folderID := r.URL.Query().Get("folderId")
	if folderID == "" {
		folderID = r.URL.Query().Get("id")
	}
	list, err := s.drive.ListFolder(r.Context(), user.ID, folderID, r.URL.Query().Get("pageToken"))
	if err != nil {
		writeDriveError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, list)
}

func (s *Server) handleDriveFile(w http.ResponseWriter, r *http.Request) {
	user, ok := s.requireUser(w, r)
	if !ok {
		return
	}
	file, err := s.drive.GetFile(r.Context(), user.ID, r.PathValue("id"))
	if err != nil {
		writeDriveError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, file)
}

func (s *Server) handleDriveContent(w http.ResponseWriter, r *http.Request) {
	user, ok := s.requireUser(w, r)
	if !ok {
		return
	}
	download, err := s.drive.Download(r.Context(), user.ID, r.PathValue("id"))
	if err != nil {
		writeDriveError(w, err)
		return
	}
	defer download.Body.Close()

	payload, err := io.ReadAll(io.LimitReader(download.Body, s.config.DriveMaxBytes+1))
	if err != nil {
		writeError(w, http.StatusBadGateway, "Could not read that Drive file")
		return
	}
	if int64(len(payload)) > s.config.DriveMaxBytes {
		writeError(w, http.StatusRequestEntityTooLarge, "That Drive file is larger than the import limit")
		return
	}

	w.Header().Set("Content-Type", download.MimeType)
	w.Header().Set("Content-Length", strconv.Itoa(len(payload)))
	w.Header().Set("Cache-Control", "private, no-store")
	w.Header().Set("X-Drive-Name", url.PathEscape(download.Filename))
	w.Header().Set("X-Drive-Mime-Type", download.DriveMime)
	if disposition := mime.FormatMediaType("attachment", map[string]string{"filename": download.Filename}); disposition != "" {
		w.Header().Set("Content-Disposition", disposition)
	}
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write(payload)
}

func (s *Server) handleDriveSync(w http.ResponseWriter, r *http.Request) {
	user, ok := s.requireUser(w, r)
	if !ok {
		return
	}
	var payload struct {
		FolderID string `json:"folderId"`
	}
	if err := decodeJSON(w, r, &payload, maxJSONBody); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	list, err := s.drive.ListFolder(r.Context(), user.ID, payload.FolderID, "")
	if err != nil {
		writeDriveError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"folderId": payload.FolderID,
		"queued":   len(list.Files),
		"files":    list.Files,
	})
}

func (s *Server) handleDriveDisconnect(w http.ResponseWriter, r *http.Request) {
	user, ok := s.requireUser(w, r)
	if !ok {
		return
	}
	if err := s.store.DeleteDriveCredential(r.Context(), user.ID); err != nil {
		writeError(w, http.StatusInternalServerError, "Could not disconnect Google Drive")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "connected": false})
}

func writeDriveError(w http.ResponseWriter, err error) {
	var driveErr *DriveError
	if errors.As(err, &driveErr) {
		writeError(w, driveErr.Status, driveErr.Message)
		return
	}
	writeError(w, http.StatusBadGateway, err.Error())
}

func (s *Server) handleSnapshotPut(w http.ResponseWriter, r *http.Request) {
	user, ok := s.requireUser(w, r)
	if !ok {
		return
	}
	payload, err := io.ReadAll(io.LimitReader(r.Body, maxSnapshotBody+1))
	if err != nil {
		writeError(w, http.StatusBadRequest, "Could not read the backup")
		return
	}
	if int64(len(payload)) > maxSnapshotBody {
		writeError(w, http.StatusRequestEntityTooLarge, "That backup is larger than 64 MB")
		return
	}
	if !json.Valid(payload) {
		writeError(w, http.StatusBadRequest, "The backup must be valid JSON")
		return
	}
	meta, err := s.store.SaveSnapshot(r.Context(), user.ID, payload)
	if err != nil {
		s.logger.Error("save snapshot", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not save the backup")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "meta": meta})
}

func (s *Server) handleSnapshotGet(w http.ResponseWriter, r *http.Request) {
	user, ok := s.requireUser(w, r)
	if !ok {
		return
	}
	payload, _, err := s.store.GetSnapshot(r.Context(), user.ID)
	if errors.Is(err, ErrNotFound) {
		writeError(w, http.StatusNotFound, "No cloud backup exists for this account yet")
		return
	}
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Could not load the cloud backup")
		return
	}
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("Content-Length", strconv.Itoa(len(payload)))
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write(payload)
}

func (s *Server) handleSnapshotMeta(w http.ResponseWriter, r *http.Request) {
	user, ok := s.requireUser(w, r)
	if !ok {
		return
	}
	meta, err := s.store.GetSnapshotMeta(r.Context(), user.ID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Could not read the backup status")
		return
	}
	writeJSON(w, http.StatusOK, meta)
}

func (s *Server) handleSyncPush(w http.ResponseWriter, _ *http.Request) {
	writeError(w, http.StatusNotImplemented, "Outbox sync is not enabled; use the study snapshot endpoints")
}

func (s *Server) handleSyncPull(w http.ResponseWriter, _ *http.Request) {
	writeJSON(w, http.StatusOK, map[string]any{
		"serverTime": time.Now().UTC().Format(time.RFC3339),
	})
}
