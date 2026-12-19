package services

import (
	"net/http/httptest"
	"net/url"
	"testing"
)

func TestParseVideoOptionsAcceptsKnownPresets(t *testing.T) {
	req := httptest.NewRequest("POST", "/api/video/process", nil)
	req.Form = url.Values{
		"action": {"filter"},
		"filter": {"noir"},
		"format": {"webm"},
	}

	opts, err := parseVideoOptions(req)
	if err != nil {
		t.Fatalf("parseVideoOptions() error = %v", err)
	}
	if opts.filter != videoFilterPresets["noir"] || opts.extension != ".webm" || opts.videoCodec != "libvpx-vp9" {
		t.Fatalf("unexpected video options: %+v", opts)
	}
}

func TestParseVideoOptionsRejectsUntrustedFilterExpressions(t *testing.T) {
	for _, filter := range []string{
		"scale=1920:1080",
		"movie=/etc/passwd",
		"cinematic;[out]",
		"unknown-preset",
	} {
		t.Run(filter, func(t *testing.T) {
			req := httptest.NewRequest("POST", "/api/video/process", nil)
			req.Form = url.Values{"action": {"filter"}, "filter": {filter}}
			if _, err := parseVideoOptions(req); err == nil {
				t.Fatal("parseVideoOptions() accepted a filter expression")
			}
		})
	}
}

func TestParseVideoOptionsRejectsInvalidCropBounds(t *testing.T) {
	tests := []url.Values{
		{"action": {"crop"}, "width": {"1280"}, "height": {"720"}, "x": {"-1"}, "y": {"0"}},
		{"action": {"crop"}, "width": {"999999"}, "height": {"720"}, "x": {"0"}, "y": {"0"}},
		{"action": {"crop"}, "width": {"1280"}, "height": {"720"}, "x": {"NaN"}, "y": {"0"}},
		{"action": {"crop"}, "width": {"8192"}, "height": {"720"}, "x": {"1"}, "y": {"0"}},
	}
	for i, form := range tests {
		t.Run(string(rune('a'+i)), func(t *testing.T) {
			req := httptest.NewRequest("POST", "/api/video/process", nil)
			req.Form = form
			if _, err := parseVideoOptions(req); err == nil {
				t.Fatal("parseVideoOptions() accepted invalid crop bounds")
			}
		})
	}
}

func TestParseVideoOptionsRejectsInvalidTrimValuesAndFormats(t *testing.T) {
	tests := []url.Values{
		{"action": {"trim"}, "start": {"NaN"}, "end": {"5"}},
		{"action": {"trim"}, "start": {"5"}, "end": {"5"}},
		{"action": {"trim"}, "start": {"0"}, "end": {"3601"}},
		{"action": {"filter"}, "filter": {"cinematic"}, "format": {"avi"}},
	}
	for i, form := range tests {
		t.Run(string(rune('a'+i)), func(t *testing.T) {
			req := httptest.NewRequest("POST", "/api/video/process", nil)
			req.Form = form
			if _, err := parseVideoOptions(req); err == nil {
				t.Fatal("parseVideoOptions() accepted invalid values")
			}
		})
	}
}

func TestBoundedBufferCapsStoredOutput(t *testing.T) {
	buffer := &boundedBuffer{limit: 5}
	if n, err := buffer.Write([]byte("123456789")); err != nil || n != 9 {
		t.Fatalf("Write() = (%d, %v), want (9, nil)", n, err)
	}
	if got := buffer.String(); got != "12345" {
		t.Fatalf("buffer contents = %q, want %q", got, "12345")
	}
}
