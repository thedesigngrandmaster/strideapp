package app

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"math"
	"net/http"
	"net/url"
	"sort"
	"strconv"
	"strings"
	"time"
)

type videoRecommendation struct {
	ID          string  `json:"id"`
	Title       string  `json:"title"`
	URL         string  `json:"url"`
	Channel     string  `json:"channel"`
	Thumbnail   string  `json:"thumbnail,omitempty"`
	Views       int64   `json:"views"`
	LikeRatio   float64 `json:"likeRatio"`
	PublishedAt string  `json:"publishedAt,omitempty"`
	Score       float64 `json:"score"`
	Reason      string  `json:"reason"`
}

type youtubeSearchResponse struct {
	Configured      bool                  `json:"configured"`
	Recommendations []videoRecommendation `json:"recommendations"`
	Message         string                `json:"message,omitempty"`
}

// GET /v1/youtube/search?q=...&course=CSC425&limit=3
//
// This is a deterministic quality filter, not a general YouTube proxy. It
// intentionally rejects low-view, low-like, and short/irrelevant results.
func (s *Server) handleYouTubeSearch(w http.ResponseWriter, r *http.Request) {
	if !s.allowUserOrService(w, r) {
		return
	}
	query := strings.TrimSpace(r.URL.Query().Get("q"))
	if query == "" {
		writeError(w, http.StatusBadRequest, "q is required")
		return
	}
	if !s.config.YouTubeConfigured() {
		writeJSON(w, http.StatusOK, youtubeSearchResponse{
			Configured:      false,
			Recommendations: []videoRecommendation{},
			Message:         "YouTube recommendations are not configured. Set YOUTUBE_API_KEY or run the n8n YouTube workflow.",
		})
		return
	}
	limit := 3
	if raw := r.URL.Query().Get("limit"); raw != "" {
		if parsed, err := parsePositiveInt(raw); err == nil {
			limit = int(parsed)
		}
	}
	if limit > 6 {
		limit = 6
	}
	if course := strings.TrimSpace(r.URL.Query().Get("course")); course != "" {
		query = course + " " + query
	}

	searchURL := url.Values{}
	searchURL.Set("part", "snippet")
	searchURL.Set("type", "video")
	searchURL.Set("maxResults", "12")
	searchURL.Set("q", query+" explainer tutorial")
	searchURL.Set("videoEmbeddable", "true")
	searchURL.Set("safeSearch", "moderate")
	searchURL.Set("relevanceLanguage", "en")

	var search youtubeSearchList
	if err := s.youtubeGET(r.Context(), "search", searchURL, &search); err != nil {
		writeError(w, http.StatusBadGateway, err.Error())
		return
	}
	if len(search.Items) == 0 {
		writeJSON(w, http.StatusOK, youtubeSearchResponse{Configured: true, Recommendations: []videoRecommendation{}})
		return
	}

	ids := make([]string, 0, len(search.Items))
	seen := make(map[string]bool)
	for _, item := range search.Items {
		id := item.ID.VideoID
		if id == "" || seen[id] {
			continue
		}
		seen[id] = true
		ids = append(ids, id)
	}
	if len(ids) == 0 {
		writeJSON(w, http.StatusOK, youtubeSearchResponse{Configured: true, Recommendations: []videoRecommendation{}})
		return
	}

	videoParams := url.Values{}
	videoParams.Set("part", "snippet,statistics,contentDetails")
	videoParams.Set("id", strings.Join(ids, ","))
	videoParams.Set("maxResults", "12")
	var videos youtubeVideoList
	if err := s.youtubeGET(r.Context(), "videos", videoParams, &videos); err != nil {
		writeError(w, http.StatusBadGateway, err.Error())
		return
	}

	candidates := make([]videoRecommendation, 0, len(videos.Items))
	for _, video := range videos.Items {
		views, _ := strconv.ParseInt(video.Statistics.ViewCount, 10, 64)
		likes, _ := strconv.ParseInt(video.Statistics.LikeCount, 10, 64)
		if views < 5_000 {
			continue
		}
		likeRatio := 0.0
		if views > 0 {
			likeRatio = float64(likes) / float64(views)
		}
		if likeRatio < 0.004 {
			continue
		}
		seconds := parseISODuration(video.ContentDetails.Duration)
		if seconds > 0 && (seconds < 120 || seconds > 2_700) {
			continue
		}

		score := math.Log10(float64(views)+1)/7*0.42 +
			clampFloat(likeRatio/0.06, 0, 1)*0.28
		reasonParts := []string{fmt.Sprintf("%s views", compactCount(views))}
		if likeRatio > 0 {
			reasonParts = append(reasonParts, fmt.Sprintf("%.1f%% likes", likeRatio*100))
		}

		comments, positive, recent := s.youtubeCommentSignal(r.Context(), video.ID)
		if comments > 0 {
			commentScore := clampFloat(positive, 0, 1)*0.7 + clampFloat(recent, 0, 1)*0.3
			score += commentScore * 0.20
			reasonParts = append(reasonParts, fmt.Sprintf("%.0f%% positive recent comments", positive*100))
		} else {
			score += 0.10
		}

		ageDays := daysSince(video.Snippet.PublishedAt)
		if ageDays >= 0 && ageDays < 1_095 {
			score += 0.10 * (1 - clampFloat(float64(ageDays)/1_095, 0, 1))
		}
		reasonParts = append(reasonParts, "relevant explainer")

		thumbnail := ""
		if video.Snippet.Thumbnails.Medium.URL != "" {
			thumbnail = video.Snippet.Thumbnails.Medium.URL
		} else {
			thumbnail = video.Snippet.Thumbnails.Default.URL
		}
		candidates = append(candidates, videoRecommendation{
			ID:          video.ID,
			Title:       video.Snippet.Title,
			URL:         "https://www.youtube.com/watch?v=" + video.ID,
			Channel:     video.Snippet.ChannelTitle,
			Thumbnail:   thumbnail,
			Views:       views,
			LikeRatio:   math.Round(likeRatio*10000) / 10000,
			PublishedAt: video.Snippet.PublishedAt,
			Score:       math.Round(score*1000) / 1000,
			Reason:      strings.Join(reasonParts, " · "),
		})
	}

	sort.SliceStable(candidates, func(i, j int) bool {
		return candidates[i].Score > candidates[j].Score
	})
	if len(candidates) > limit {
		candidates = candidates[:limit]
	}
	writeJSON(w, http.StatusOK, youtubeSearchResponse{
		Configured:      true,
		Recommendations: candidates,
	})
}

func (s *Server) allowUserOrService(w http.ResponseWriter, r *http.Request) bool {
	if user, ok := r.Context().Value(userContextKey).(User); ok && user.ID != "" {
		return true
	}
	return s.requireService(w, r)
}

func (s *Server) youtubeGET(ctx context.Context, endpoint string, params url.Values, destination any) error {
	params.Set("key", s.config.YouTubeAPIKey)
	requestURL := "https://www.googleapis.com/youtube/v3/" + endpoint + "?" + params.Encode()
	request, err := http.NewRequestWithContext(ctx, http.MethodGet, requestURL, nil)
	if err != nil {
		return err
	}
	client := &http.Client{Timeout: 20 * time.Second}
	response, err := client.Do(request)
	if err != nil {
		return fmt.Errorf("YouTube request failed: %w", err)
	}
	defer response.Body.Close()
	body, err := io.ReadAll(io.LimitReader(response.Body, 4<<20))
	if err != nil {
		return errors.New("could not read the YouTube response")
	}
	if response.StatusCode != http.StatusOK {
		return fmt.Errorf("YouTube returned %s: %s", response.Status, truncateRunes(string(body), 300))
	}
	if err := json.Unmarshal(body, destination); err != nil {
		return fmt.Errorf("invalid YouTube response: %w", err)
	}
	return nil
}

func (s *Server) youtubeCommentSignal(ctx context.Context, videoID string) (int, float64, float64) {
	params := url.Values{}
	params.Set("part", "snippet")
	params.Set("videoId", videoID)
	params.Set("maxResults", "20")
	params.Set("order", "relevance")
	params.Set("textFormat", "plainText")
	var comments youtubeCommentList
	if err := s.youtubeGET(ctx, "commentThreads", params, &comments); err != nil {
		return 0, 0, 0
	}
	if len(comments.Items) == 0 {
		return 0, 0, 0
	}
	positive := 0
	recent := 0
	now := time.Now()
	for _, item := range comments.Items {
		text := strings.ToLower(item.Snippet.TopLevelComment.Snippet.TextDisplay)
		if containsAny(text, positiveWords) {
			positive++
		}
		if containsAny(text, negativeWords) {
			positive--
		}
		if published, err := time.Parse(time.RFC3339, item.Snippet.TopLevelComment.Snippet.PublishedAt); err == nil {
			if now.Sub(published) <= 365*24*time.Hour {
				recent++
			}
		}
	}
	positiveRatio := clampFloat(float64(positive)/float64(len(comments.Items)), 0, 1)
	recentRatio := clampFloat(float64(recent)/float64(len(comments.Items)), 0, 1)
	return len(comments.Items), positiveRatio, recentRatio
}

var positiveWords = []string{
	"thank", "helpful", "explains", "clear", "great", "best", "easy", "finally", "understood", "perfect",
}

var negativeWords = []string{
	"confusing", "wrong", "bad", "boring", "doesn't explain", "not helpful", "waste",
}

func containsAny(value string, words []string) bool {
	for _, word := range words {
		if strings.Contains(value, word) {
			return true
		}
	}
	return false
}

func clampFloat(value, min, max float64) float64 {
	return math.Max(min, math.Min(max, value))
}

func compactCount(value int64) string {
	switch {
	case value >= 1_000_000:
		return fmt.Sprintf("%.1fM", float64(value)/1_000_000)
	case value >= 1_000:
		return fmt.Sprintf("%.1fK", float64(value)/1_000)
	default:
		return strconv.FormatInt(value, 10)
	}
}

func daysSince(raw string) int {
	published, err := time.Parse(time.RFC3339, raw)
	if err != nil {
		return -1
	}
	return int(time.Since(published).Hours() / 24)
}

func parseISODuration(raw string) int {
	if raw == "" {
		return 0
	}
	total := 0
	number := ""
	for _, char := range raw {
		switch {
		case char >= '0' && char <= '9':
			number += string(char)
		case char == 'H':
			value, _ := strconv.Atoi(number)
			total += value * 3600
			number = ""
		case char == 'M':
			value, _ := strconv.Atoi(number)
			total += value * 60
			number = ""
		case char == 'S':
			value, _ := strconv.Atoi(number)
			total += value
			number = ""
		}
	}
	return total
}

type youtubeSearchList struct {
	Items []struct {
		ID struct {
			VideoID string `json:"videoId"`
		} `json:"id"`
		Snippet struct {
			Title string `json:"title"`
		} `json:"snippet"`
	} `json:"items"`
}

type youtubeVideoList struct {
	Items []struct {
		ID      string `json:"id"`
		Snippet struct {
			Title        string `json:"title"`
			ChannelTitle string `json:"channelTitle"`
			PublishedAt  string `json:"publishedAt"`
			Thumbnails   struct {
				Default struct {
					URL string `json:"url"`
				} `json:"default"`
				Medium struct {
					URL string `json:"url"`
				} `json:"medium"`
			} `json:"thumbnails"`
		} `json:"snippet"`
		Statistics struct {
			ViewCount    string `json:"viewCount"`
			LikeCount    string `json:"likeCount"`
			CommentCount string `json:"commentCount"`
		} `json:"statistics"`
		ContentDetails struct {
			Duration string `json:"duration"`
		} `json:"contentDetails"`
	} `json:"items"`
}

type youtubeCommentList struct {
	Items []struct {
		Snippet struct {
			TopLevelComment struct {
				Snippet struct {
					TextDisplay string `json:"textDisplay"`
					PublishedAt string `json:"publishedAt"`
				} `json:"snippet"`
			} `json:"topLevelComment"`
		} `json:"snippet"`
	} `json:"items"`
}
