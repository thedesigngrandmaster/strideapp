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

const (
	googleAuthEndpoint  = "https://accounts.google.com/o/oauth2/v2/auth"
	googleTokenEndpoint = "https://oauth2.googleapis.com/token"
	googleUserEndpoint  = "https://openidconnect.googleapis.com/v1/userinfo"
	googleDriveScope    = "https://www.googleapis.com/auth/drive.readonly"
)

type GoogleService struct {
	config Config
	store  *Store
	client *http.Client
}

type GoogleToken struct {
	AccessToken  string
	RefreshToken string
	ExpiresAt    int64
	Scope        string
	TokenType    string
}

type GoogleUser struct {
	Subject string `json:"sub"`
	Email   string `json:"email"`
	Name    string `json:"name"`
	Picture string `json:"picture"`
}

type googleTokenPayload struct {
	AccessToken      string `json:"access_token"`
	RefreshToken     string `json:"refresh_token"`
	ExpiresIn        int64  `json:"expires_in"`
	Scope            string `json:"scope"`
	TokenType        string `json:"token_type"`
	Error            string `json:"error"`
	ErrorDescription string `json:"error_description"`
}

func NewGoogleService(config Config, store *Store) *GoogleService {
	return &GoogleService{
		config: config,
		store:  store,
		client: &http.Client{Timeout: 45 * time.Second},
	}
}

func (g *GoogleService) AuthURL(state string) string {
	params := url.Values{
		"client_id":              {g.config.GoogleClientID},
		"redirect_uri":           {g.config.GoogleRedirectURL},
		"response_type":          {"code"},
		"scope":                  {"openid email profile " + googleDriveScope},
		"access_type":            {"offline"},
		"prompt":                 {"select_account consent"},
		"include_granted_scopes": {"true"},
		"state":                  {state},
	}
	return googleAuthEndpoint + "?" + params.Encode()
}

func (g *GoogleService) ExchangeCode(ctx context.Context, code string) (GoogleToken, error) {
	form := url.Values{
		"code":          {code},
		"client_id":     {g.config.GoogleClientID},
		"client_secret": {g.config.GoogleClientSecret},
		"redirect_uri":  {g.config.GoogleRedirectURL},
		"grant_type":    {"authorization_code"},
	}
	return g.tokenRequest(ctx, form)
}

func (g *GoogleService) RefreshToken(ctx context.Context, refreshToken string) (GoogleToken, error) {
	form := url.Values{
		"refresh_token": {refreshToken},
		"client_id":     {g.config.GoogleClientID},
		"client_secret": {g.config.GoogleClientSecret},
		"grant_type":    {"refresh_token"},
	}
	return g.tokenRequest(ctx, form)
}

func (g *GoogleService) tokenRequest(ctx context.Context, form url.Values) (GoogleToken, error) {
	request, err := http.NewRequestWithContext(ctx, http.MethodPost, googleTokenEndpoint,
		strings.NewReader(form.Encode()))
	if err != nil {
		return GoogleToken{}, err
	}
	request.Header.Set("Content-Type", "application/x-www-form-urlencoded")

	response, err := g.client.Do(request)
	if err != nil {
		return GoogleToken{}, err
	}
	defer response.Body.Close()

	body, err := io.ReadAll(io.LimitReader(response.Body, 2<<20))
	if err != nil {
		return GoogleToken{}, err
	}
	var payload googleTokenPayload
	if err := json.Unmarshal(body, &payload); err != nil {
		return GoogleToken{}, fmt.Errorf("decode Google token response: %w", err)
	}
	if response.StatusCode >= 400 || payload.Error != "" {
		message := payload.ErrorDescription
		if message == "" {
			message = payload.Error
		}
		if message == "" {
			message = fmt.Sprintf("Google token endpoint returned %d", response.StatusCode)
		}
		return GoogleToken{}, errors.New(message)
	}
	if payload.AccessToken == "" {
		return GoogleToken{}, errors.New("Google did not return an access token")
	}
	expiresIn := payload.ExpiresIn
	if expiresIn <= 0 {
		expiresIn = 3600
	}
	tokenType := payload.TokenType
	if tokenType == "" {
		tokenType = "Bearer"
	}
	return GoogleToken{
		AccessToken:  payload.AccessToken,
		RefreshToken: payload.RefreshToken,
		ExpiresAt:    time.Now().Add(time.Duration(expiresIn) * time.Second).Unix(),
		Scope:        payload.Scope,
		TokenType:    tokenType,
	}, nil
}

func (g *GoogleService) UserInfo(ctx context.Context, accessToken string) (GoogleUser, error) {
	request, err := http.NewRequestWithContext(ctx, http.MethodGet, googleUserEndpoint, nil)
	if err != nil {
		return GoogleUser{}, err
	}
	request.Header.Set("Authorization", "Bearer "+accessToken)
	response, err := g.client.Do(request)
	if err != nil {
		return GoogleUser{}, err
	}
	defer response.Body.Close()
	body, err := io.ReadAll(io.LimitReader(response.Body, 1<<20))
	if err != nil {
		return GoogleUser{}, err
	}
	if response.StatusCode >= 400 {
		return GoogleUser{}, fmt.Errorf("Google userinfo returned %d", response.StatusCode)
	}
	var user GoogleUser
	if err := json.Unmarshal(body, &user); err != nil {
		return GoogleUser{}, err
	}
	if user.Email == "" {
		return GoogleUser{}, errors.New("Google did not return an email address")
	}
	return user, nil
}

func (g *GoogleService) SaveCredential(ctx context.Context, userID string, token GoogleToken) error {
	return g.store.SaveDriveCredential(ctx, userID, DriveCredential{
		AccessToken:  token.AccessToken,
		RefreshToken: token.RefreshToken,
		ExpiresAt:    token.ExpiresAt,
		Scope:        token.Scope,
		TokenType:    token.TokenType,
	})
}

func (g *GoogleService) AccessToken(ctx context.Context, userID string) (string, error) {
	credential, err := g.store.GetDriveCredential(ctx, userID)
	if errors.Is(err, ErrNotFound) {
		return "", errors.New("Google Drive is not connected for this account")
	}
	if err != nil {
		return "", err
	}
	if credential.ExpiresAt > time.Now().Add(60*time.Second).Unix() && credential.AccessToken != "" {
		return credential.AccessToken, nil
	}
	if credential.RefreshToken == "" {
		return "", errors.New("Google Drive access expired. Reconnect Google Drive.")
	}
	refreshed, err := g.RefreshToken(ctx, credential.RefreshToken)
	if err != nil {
		return "", fmt.Errorf("refresh Google Drive access: %w", err)
	}
	if refreshed.RefreshToken == "" {
		refreshed.RefreshToken = credential.RefreshToken
	}
	if err := g.SaveCredential(ctx, userID, refreshed); err != nil {
		return "", err
	}
	return refreshed.AccessToken, nil
}

func (g *GoogleService) DriveConnected(ctx context.Context, userID string) bool {
	_, err := g.store.GetDriveCredential(ctx, userID)
	return err == nil
}
