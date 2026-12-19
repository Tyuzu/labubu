package services

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"math"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"strings"
	"time"
)

const (
	maxVideoDurationSeconds = 60 * 60
	maxVideoDimension       = 8192
	maxVideoOutputSize      = 200 << 20
	maxFFmpegLogBytes       = 64 << 10
	videoProbeTimeout       = 10 * time.Second
	videoJobTimeout         = 5 * time.Minute
)

var videoProcessingSlots = make(chan struct{}, 1)

var videoFilterPresets = map[string]string{
	"cinematic": "eq=contrast=1.15:saturation=1.35:brightness=0.04",
	"warm":      "eq=contrast=1.1:saturation=1.4:brightness=0.08",
	"cool":      "eq=contrast=1.2:saturation=0.95:brightness=-0.03",
	"vintage":   "eq=contrast=1.35:saturation=0.8:brightness=0.06",
	"contrast":  "eq=contrast=1.6:saturation=1.2:brightness=0.02",
	"grayscale": "eq=contrast=1.12:saturation=0.1:brightness=0.02",
	"sepia":     "eq=contrast=1.18:saturation=0.8:brightness=0.05,colorchannelmixer=rr=1.2:gg=0.8:bb=0.6",
	"noir":      "format=gray,eq=contrast=1.7:brightness=-0.04",
	"sharp":     "unsharp=5:5:1.2:5:5:0.8",
	"sunset":    "eq=contrast=1.25:saturation=1.5:brightness=0.09",
	"dreamy":    "eq=contrast=1.08:saturation=1.1:brightness=0.08",
}

type videoOptions struct {
	format     string
	extension  string
	videoCodec string
	audioCodec string
	filter     string
	cropX      int
	cropY      int
	cropWidth  int
	cropHeight int
	trimStart  float64
	trimEnd    float64
}

func ProcessVideoUpload(r *http.Request) ([]byte, string, string, error) {
	if r == nil || r.Body == nil {
		return nil, "", "", newStatusError(http.StatusBadRequest, "Video upload is required")
	}

	r.Body = http.MaxBytesReader(nil, r.Body, MaxVideoUploadSize+(10<<20))
	select {
	case videoProcessingSlots <- struct{}{}:
		defer func() { <-videoProcessingSlots }()
	case <-r.Context().Done():
		return nil, "", "", newStatusError(http.StatusRequestTimeout, "Video processing was cancelled")
	default:
		return nil, "", "", newStatusError(http.StatusServiceUnavailable, "Video processing is busy. Please try again shortly.")
	}

	if err := r.ParseMultipartForm(10 << 20); err != nil {
		return nil, "", "", newStatusError(http.StatusBadRequest, "Unable to parse upload or upload exceeds the size limit")
	}
	if r.MultipartForm != nil {
		defer r.MultipartForm.RemoveAll()
	}
	if err := ValidateVideoUpload(r.MultipartForm); err != nil {
		return nil, "", "", newStatusError(http.StatusBadRequest, err.Error())
	}

	opts, err := parseVideoOptions(r)
	if err != nil {
		return nil, "", "", err
	}

	ffmpegPath, err := exec.LookPath("ffmpeg")
	if err != nil {
		return nil, "", "", newStatusError(http.StatusServiceUnavailable, "Self-hosted FFmpeg is not available on this server right now. Use the browser-based option or try again later.")
	}

	file, header, err := r.FormFile("video")
	if err != nil {
		return nil, "", "", newStatusError(http.StatusBadRequest, "Video file is required")
	}
	defer file.Close()

	tempDir, err := os.MkdirTemp("", "imigi-video-")
	if err != nil {
		return nil, "", "", newStatusError(http.StatusInternalServerError, "Unable to create working directory")
	}
	defer os.RemoveAll(tempDir)

	inputExt := strings.ToLower(filepath.Ext(header.Filename))
	inputPath := filepath.Join(tempDir, "input"+inputExt)
	outputPath := filepath.Join(tempDir, "output"+opts.extension)

	outFile, err := os.OpenFile(inputPath, os.O_CREATE|os.O_EXCL|os.O_WRONLY, 0o600)
	if err != nil {
		return nil, "", "", newStatusError(http.StatusInternalServerError, "Unable to save uploaded video")
	}
	written, copyErr := io.Copy(outFile, io.LimitReader(file, MaxVideoUploadSize+1))
	closeErr := outFile.Close()
	if copyErr != nil || closeErr != nil {
		return nil, "", "", newStatusError(http.StatusInternalServerError, "Unable to read uploaded video")
	}
	if written <= 0 || written > MaxVideoUploadSize || (header.Size > 0 && written != header.Size) {
		return nil, "", "", newStatusError(http.StatusBadRequest, "Video file is empty, oversized, or incomplete")
	}

	ffprobePath, err := exec.LookPath("ffprobe")
	if err != nil {
		return nil, "", "", newStatusError(http.StatusServiceUnavailable, "Video metadata inspection is unavailable on this server")
	}
	probeCtx, cancelProbe := context.WithTimeout(r.Context(), videoProbeTimeout)
	width, height, duration, probeErr := probeVideoMetadata(probeCtx, ffprobePath, inputPath)
	cancelProbe()
	if probeErr != nil {
		if errors.Is(r.Context().Err(), context.Canceled) {
			return nil, "", "", newStatusError(http.StatusRequestTimeout, "Video processing was cancelled")
		}
		if errors.Is(r.Context().Err(), context.DeadlineExceeded) || errors.Is(probeErr, context.DeadlineExceeded) {
			return nil, "", "", newStatusError(http.StatusGatewayTimeout, "Video inspection exceeded the time limit")
		}
		log.Printf("ffprobe rejected video: %v", probeErr)
		return nil, "", "", newStatusError(http.StatusUnprocessableEntity, "Unable to inspect this video")
	}
	if duration > maxVideoDurationSeconds || width > maxVideoDimension || height > maxVideoDimension {
		return nil, "", "", newStatusError(http.StatusBadRequest, "Video duration or dimensions exceed the supported limits")
	}
	if r.FormValue("action") == "crop" && (opts.cropX+opts.cropWidth > width || opts.cropY+opts.cropHeight > height) {
		return nil, "", "", newStatusError(http.StatusBadRequest, "Crop area extends beyond the video frame")
	}

	args := []string{
		"-nostdin", "-hide_banner", "-loglevel", "error", "-y",
		"-protocol_whitelist", "file,pipe", "-i", inputPath,
		"-map", "0:v:0", "-map", "0:a?", "-threads", "2",
	}
	switch r.FormValue("action") {
	case "crop":
		args = append(args, "-vf", fmt.Sprintf("crop=%d:%d:%d:%d", opts.cropWidth, opts.cropHeight, opts.cropX, opts.cropY))
	case "trim":
		args = append(args, "-ss", strconv.FormatFloat(opts.trimStart, 'f', 3, 64), "-to", strconv.FormatFloat(opts.trimEnd, 'f', 3, 64))
	case "filter":
		args = append(args, "-vf", opts.filter)
	default:
		return nil, "", "", newStatusError(http.StatusBadRequest, "Unsupported video action")
	}
	args = append(args,
		"-t", strconv.Itoa(maxVideoDurationSeconds), "-fs", strconv.Itoa(maxVideoOutputSize),
		"-c:v", opts.videoCodec, "-preset", "veryfast", "-c:a", opts.audioCodec, outputPath,
	)

	ctx, cancel := context.WithTimeout(r.Context(), videoJobTimeout)
	defer cancel()
	cmd := exec.CommandContext(ctx, ffmpegPath, args...)
	cmd.Dir = tempDir
	cmd.Stdout = io.Discard
	cmd.Stderr = io.Discard
	if err := cmd.Run(); err != nil {
		if errors.Is(ctx.Err(), context.DeadlineExceeded) {
			return nil, "", "", newStatusError(http.StatusGatewayTimeout, "Video processing exceeded the time limit")
		}
		if r.Context().Err() != nil {
			return nil, "", "", newStatusError(http.StatusRequestTimeout, "Video processing was cancelled")
		}
		log.Printf("FFmpeg video job failed: %v", err)
		return nil, "", "", newStatusError(http.StatusUnprocessableEntity, "FFmpeg could not process this video")
	}

	info, err := os.Stat(outputPath)
	if err != nil || !info.Mode().IsRegular() || info.Size() <= 0 || info.Size() > maxVideoOutputSize {
		return nil, "", "", newStatusError(http.StatusUnprocessableEntity, "Processed video is missing or exceeds the output size limit")
	}
	resultBytes, err := os.ReadFile(outputPath)
	if err != nil {
		return nil, "", "", newStatusError(http.StatusInternalServerError, "Unable to read processed video")
	}

	baseName := strings.TrimSuffix(filepath.Base(header.Filename), filepath.Ext(header.Filename))
	fileName := baseName + "-processed" + opts.extension
	contentType := "video/mp4"
	switch opts.format {
	case "webm":
		contentType = "video/webm"
	case "mov":
		contentType = "video/quicktime"
	}
	return resultBytes, fileName, contentType, nil
}

type videoProbeResult struct {
	Format struct {
		Duration string `json:"duration"`
	} `json:"format"`
	Streams []struct {
		CodecType string `json:"codec_type"`
		Width     int    `json:"width"`
		Height    int    `json:"height"`
	} `json:"streams"`
}

func probeVideoMetadata(ctx context.Context, ffprobePath, inputPath string) (int, int, float64, error) {
	args := []string{
		"-v", "error", "-protocol_whitelist", "file,pipe", "-show_entries",
		"format=duration:stream=codec_type,width,height", "-of", "json", inputPath,
	}
	cmd := exec.CommandContext(ctx, ffprobePath, args...)
	output := &boundedBuffer{limit: maxFFmpegLogBytes}
	cmd.Stdout = output
	cmd.Stderr = io.Discard
	if err := cmd.Run(); err != nil {
		return 0, 0, 0, err
	}

	var probe videoProbeResult
	if err := json.Unmarshal([]byte(output.String()), &probe); err != nil {
		return 0, 0, 0, err
	}
	duration, err := strconv.ParseFloat(probe.Format.Duration, 64)
	if err != nil || math.IsNaN(duration) || math.IsInf(duration, 0) || duration <= 0 || duration > maxVideoDurationSeconds {
		return 0, 0, 0, fmt.Errorf("invalid or unsupported video duration")
	}
	for _, stream := range probe.Streams {
		if stream.CodecType != "video" {
			continue
		}
		if stream.Width < 1 || stream.Height < 1 || stream.Width > maxVideoDimension || stream.Height > maxVideoDimension {
			return 0, 0, 0, fmt.Errorf("video dimensions exceed supported limits")
		}
		return stream.Width, stream.Height, duration, nil
	}
	return 0, 0, 0, fmt.Errorf("video stream not found")
}

func parseVideoOptions(r *http.Request) (videoOptions, error) {
	opts := videoOptions{format: strings.ToLower(strings.TrimSpace(r.FormValue("format")))}
	if opts.format == "" {
		opts.format = "mp4"
	}
	switch opts.format {
	case "mp4":
		opts.extension, opts.videoCodec, opts.audioCodec = ".mp4", "libx264", "aac"
	case "mov":
		opts.extension, opts.videoCodec, opts.audioCodec = ".mov", "libx264", "aac"
	case "webm":
		opts.extension, opts.videoCodec, opts.audioCodec = ".webm", "libvpx-vp9", "libopus"
	default:
		return videoOptions{}, newStatusError(http.StatusBadRequest, "Unsupported output format")
	}

	switch r.FormValue("action") {
	case "crop":
		var err error
		if opts.cropX, err = parseBoundedInt(r.FormValue("x"), 0, maxVideoDimension); err != nil {
			return videoOptions{}, newStatusError(http.StatusBadRequest, "Crop X must be a non-negative integer within the supported range")
		}
		if opts.cropY, err = parseBoundedInt(r.FormValue("y"), 0, maxVideoDimension); err != nil {
			return videoOptions{}, newStatusError(http.StatusBadRequest, "Crop Y must be a non-negative integer within the supported range")
		}
		if opts.cropWidth, err = parseBoundedInt(r.FormValue("width"), 2, maxVideoDimension); err != nil {
			return videoOptions{}, newStatusError(http.StatusBadRequest, "Crop width must be between 2 and 8192 pixels")
		}
		if opts.cropHeight, err = parseBoundedInt(r.FormValue("height"), 2, maxVideoDimension); err != nil {
			return videoOptions{}, newStatusError(http.StatusBadRequest, "Crop height must be between 2 and 8192 pixels")
		}
		if opts.cropX+opts.cropWidth > maxVideoDimension || opts.cropY+opts.cropHeight > maxVideoDimension {
			return videoOptions{}, newStatusError(http.StatusBadRequest, "Crop bounds exceed the supported dimensions")
		}
	case "trim":
		var err error
		if opts.trimStart, err = parseBoundedFloat(r.FormValue("start"), 0, maxVideoDurationSeconds); err != nil {
			return videoOptions{}, newStatusError(http.StatusBadRequest, "Trim start must be a valid time between 0 and 3600 seconds")
		}
		if opts.trimEnd, err = parseBoundedFloat(r.FormValue("end"), 0, maxVideoDurationSeconds); err != nil || opts.trimEnd <= opts.trimStart {
			return videoOptions{}, newStatusError(http.StatusBadRequest, "Trim end must be after the start and no more than 3600 seconds")
		}
	case "filter":
		preset := strings.ToLower(strings.TrimSpace(r.FormValue("filter")))
		if preset == "" {
			preset = "cinematic"
		}
		filter, ok := videoFilterPresets[preset]
		if !ok {
			return videoOptions{}, newStatusError(http.StatusBadRequest, "Unsupported video filter preset")
		}
		opts.filter = filter
	default:
		return videoOptions{}, newStatusError(http.StatusBadRequest, "Unsupported video action")
	}
	return opts, nil
}

func parseBoundedInt(value string, min, max int) (int, error) {
	parsed, err := strconv.Atoi(strings.TrimSpace(value))
	if err != nil || parsed < min || parsed > max {
		return 0, fmt.Errorf("value must be between %d and %d", min, max)
	}
	return parsed, nil
}

func parseBoundedFloat(value string, min, max float64) (float64, error) {
	parsed, err := strconv.ParseFloat(strings.TrimSpace(value), 64)
	if err != nil || math.IsNaN(parsed) || math.IsInf(parsed, 0) || parsed < min || parsed > max {
		return 0, fmt.Errorf("value must be between %.0f and %.0f", min, max)
	}
	return parsed, nil
}

type boundedBuffer struct {
	buffer bytes.Buffer
	limit  int
}

func (b *boundedBuffer) Write(value []byte) (int, error) {
	length := len(value)
	remaining := b.limit - b.buffer.Len()
	if remaining > 0 {
		if length > remaining {
			value = value[:remaining]
		}
		_, _ = b.buffer.Write(value)
	}
	return length, nil
}

func (b *boundedBuffer) String() string {
	return b.buffer.String()
}
