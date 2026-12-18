// Cross-platform MADE90 / Codex Micro HID framing and protocol helpers.
// @author zhongzhaorui
package main

import (
	"bytes"
	"encoding/json"
	"path/filepath"
	"strings"
)

const (
	TargetVendorID  uint16 = 0x303A
	TargetProductID uint16 = 0x8360
	TargetUsagePage uint16 = 0xFF00
	TargetUsage     uint16 = 0x01
	ConfigUsagePage uint16 = 0xFF60
	ConfigUsage     uint16 = 0x61
	ReportID        byte   = 0x06
	ReportSize             = 64
	FrameMarker     byte   = 0x02
	MaxChunkBytes          = 61
)

func crc16CcittFalse(data []byte) uint16 {
	var crc uint16 = 0xFFFF
	for _, b := range data {
		crc ^= uint16(b) << 8
		for i := 0; i < 8; i++ {
			if crc&0x8000 != 0 {
				crc = (crc << 1) ^ 0x1021
			} else {
				crc <<= 1
			}
		}
	}
	return crc
}

func physicalKeyForMatrixIndex(idx uint8) string {
	switch idx {
	case 29:
		return "num_div"
	case 30:
		return "num_mul"
	case 31:
		return "num_minus"
	case 47:
		return "num_7"
	case 48:
		return "num_8"
	case 49:
		return "num_9"
	case 64:
		return "num_4"
	case 65:
		return "num_5"
	case 66:
		return "num_6"
	case 67:
		return "num_plus"
	case 82:
		return "num_1"
	case 83:
		return "num_2"
	case 84:
		return "num_3"
	case 94:
		return "num_0"
	case 95:
		return "num_dot"
	case 96:
		return "num_enter"
	default:
		return ""
	}
}

func buildConfigFrame(module, cmd byte, payload []byte, route uint16) [ReportSize]byte {
	var frame [ReportSize]byte
	plen := len(payload)
	if plen > 56 {
		plen = 56
	}
	crc := crc16CcittFalse(payload[:plen])
	frame[0] = module
	frame[1] = cmd
	frame[2] = byte(plen & 0xFF)
	frame[3] = byte((plen >> 8) & 0xFF)
	frame[4] = byte(route & 0xFF)
	frame[5] = byte((route >> 8) & 0xFF)
	frame[6] = byte(crc & 0xFF)
	frame[7] = byte((crc >> 8) & 0xFF)
	if plen > 0 {
		copy(frame[8:], payload[:plen])
	}
	return frame
}

func encodeRPCFrames(jsonBytes []byte, rawMode bool, outReportLen int) [][]byte {
	if outReportLen < ReportSize {
		outReportLen = ReportSize
	}
	wire := make([]byte, len(jsonBytes)+2)
	copy(wire, jsonBytes)
	wire[len(jsonBytes)] = '\r'
	wire[len(jsonBytes)+1] = '\n'

	maxPayload := MaxChunkBytes
	if rawMode {
		maxPayload = ReportSize - 1
	}

	var frames [][]byte
	for offset := 0; offset < len(wire); {
		remaining := len(wire) - offset
		chunkLen := remaining
		if chunkLen > maxPayload {
			chunkLen = maxPayload
		}
		report := make([]byte, outReportLen)
		report[0] = ReportID
		if rawMode {
			copy(report[1:], wire[offset:offset+chunkLen])
		} else {
			report[1] = FrameMarker
			report[2] = byte(chunkLen)
			copy(report[3:], wire[offset:offset+chunkLen])
		}
		frames = append(frames, report)
		offset += chunkLen
	}
	return frames
}

type decodedMessage struct {
	Type   string `json:"type"`
	JSON   any    `json:"json,omitempty"`
	Raw    string `json:"raw"`
	Hex    string `json:"hex"`
}

func formatHex(data []byte) string {
	const digits = "0123456789ABCDEF"
	if len(data) == 0 {
		return ""
	}
	var b strings.Builder
	b.Grow(len(data) * 3)
	for i, v := range data {
		if i > 0 {
			b.WriteByte(' ')
		}
		b.WriteByte(digits[v>>4])
		b.WriteByte(digits[v&0x0F])
	}
	return b.String()
}

func flushCompleteLines(rxBuf *[]byte, hexStr string) []decodedMessage {
	var out []decodedMessage
	for {
		idx := bytes.IndexByte(*rxBuf, '\n')
		if idx < 0 {
			if len(*rxBuf) > 8192 {
				*rxBuf = (*rxBuf)[:0]
			}
			break
		}
		line := strings.TrimSpace(string((*rxBuf)[:idx]))
		*rxBuf = (*rxBuf)[idx+1:]
		if line == "" {
			continue
		}
		var parsed any
		if err := json.Unmarshal([]byte(line), &parsed); err == nil && parsed != nil {
			out = append(out, decodedMessage{
				Type: "rpc_rx",
				JSON: parsed,
				Raw:  line,
				Hex:  hexStr,
			})
		} else {
			out = append(out, decodedMessage{
				Type: "text_rx",
				Raw:  line,
				Hex:  hexStr,
			})
		}
	}
	return out
}

func decodeRPCReport(report []byte, rxBuf *[]byte) []decodedMessage {
	if len(report) == 0 {
		return nil
	}
	hexStr := formatHex(report)
	payload := report
	if payload[0] == ReportID {
		payload = payload[1:]
	}
	if len(payload) >= 2 && payload[0] == FrameMarker {
		frameLen := int(payload[1])
		avail := len(payload) - 2
		if frameLen > 0 && frameLen <= avail {
			*rxBuf = append(*rxBuf, payload[2:2+frameLen]...)
			return flushCompleteLines(rxBuf, hexStr)
		}
	}

	looksASCII := false
	validLen := 0
	for i := 0; i < len(payload); i++ {
		c := payload[i]
		if c == 0x00 {
			break
		}
		if (c >= 0x20 && c <= 0x7E) || c == '\r' || c == '\n' || c == '\t' {
			validLen = i + 1
			if c == '{' || c == '[' || c == '\n' {
				looksASCII = true
			}
		} else {
			looksASCII = false
			break
		}
	}
	if looksASCII && validLen > 0 {
		*rxBuf = append(*rxBuf, payload[:validLen]...)
		return flushCompleteLines(rxBuf, hexStr)
	}
	return nil
}

func normalizeConfigInput(report []byte) []byte {
	// Windows HID inserts Report ID 0x00 at byte 0 for numbered-less 64-byte collections.
	if len(report) == ReportSize+1 && report[0] == 0x00 {
		return report[1:]
	}
	return report
}

type numpadEntry struct {
	MatrixIndex uint8 `json:"matrixIndex"`
	Flags       uint8 `json:"flags"`
	Count       uint8 `json:"count"`
	TypeByte    uint8 `json:"typeByte"`
	Code        uint8 `json:"code"`
}

type configParser struct {
	route          uint16
	routeConfirmed bool
	codexKnown     bool
	codexActive    bool
	activeLayer    int
	baseLayer      uint8
	keymapEmitted  bool
	entries        map[string]numpadEntry
}

func newConfigParser() *configParser {
	return &configParser{
		route:       0x0001,
		activeLayer: -1,
		entries:     make(map[string]numpadEntry, 16),
	}
}

type configParseResult struct {
	BatteryEvent     *int
	CodexModeEvent   *bool
	NeedKeymapLayer  *uint8
	KeymapPayload    map[string]any
}

func (p *configParser) resetKeymapQuery(baseLayer uint8) {
	p.baseLayer = baseLayer
	p.keymapEmitted = false
	p.entries = make(map[string]numpadEntry, 16)
}

func (p *configParser) parseReport(raw []byte) configParseResult {
	var res configParseResult
	report := normalizeConfigInput(raw)
	if len(report) < 8 {
		return res
	}
	mod := report[0]
	cmd := report[1]
	plen := int(uint16(report[2]) | (uint16(report[3]) << 8))
	route := uint16(report[4]) | (uint16(report[5]) << 8)
	if plen > len(report)-8 {
		return res
	}
	payload := report[8:]

	if mod != 0x08 {
		p.route = route
		p.routeConfirmed = true
	}

	if mod == 0x08 && cmd == 0x08 && plen >= 3 {
		b := int(payload[2])
		res.BatteryEvent = &b
		return res
	}

	if mod == 0x01 && cmd == 0x2E && plen >= 2 {
		p.codexKnown = true
		p.codexActive = payload[1] != 0
		if p.keymapEmitted {
			v := p.codexActive
			res.CodexModeEvent = &v
		}
		return res
	}

	if mod == 0x02 && cmd == 0x01 && plen >= 1 {
		p.activeLayer = int(payload[0])
		baseLayer := payload[0] & 0xFE
		p.resetKeymapQuery(baseLayer)
		res.NeedKeymapLayer = &baseLayer
		return res
	}

	if mod == 0x02 && cmd == 0x03 && plen >= 7 {
		layer := payload[0]
		startIdx := payload[1]
		endIdx := payload[2]
		if layer != p.baseLayer || endIdx < startIdx {
			return res
		}
		count := int(endIdx) - int(startIdx) + 1
		if 3+count*4 > plen {
			return res
		}
		for i := 0; i < count; i++ {
			idx := uint8(int(startIdx) + i)
			phys := physicalKeyForMatrixIndex(idx)
			if phys == "" {
				continue
			}
			ent := payload[3+i*4:]
			p.entries[phys] = numpadEntry{
				MatrixIndex: idx,
				Flags:       ent[0],
				Count:       ent[1],
				TypeByte:    ent[2],
				Code:        ent[3],
			}
		}
		if !p.keymapEmitted && len(p.entries) >= 16 {
			p.keymapEmitted = true
			copied := make(map[string]numpadEntry, len(p.entries))
			for k, v := range p.entries {
				copied[k] = v
			}
			var codexVal any = nil
			if p.codexKnown {
				codexVal = p.codexActive
			}
			res.KeymapPayload = map[string]any{
				"type":        "made90_keymap",
				"route":       p.route,
				"codexMode":   codexVal,
				"activeLayer": p.activeLayer,
				"baseLayer":   p.baseLayer,
				"entries":     copied,
			}
		}
	}
	return res
}

func hostTagForExeName(exeName string) string {
	base := strings.ToLower(strings.TrimSpace(filepath.Base(strings.ReplaceAll(exeName, "\\", "/"))))
	switch base {
	case "antigravity", "antigravity.exe":
		return "agy"
	case "orca", "orca.exe":
		return "orca"
	case "codex", "codex.exe", "chatgpt", "chatgpt.exe":
		return "codex"
	default:
		return ""
	}
}

func deviceKindForNames(product, manufacturer string) string {
	p := strings.ToLower(product)
	m := strings.ToLower(manufacturer)
	if strings.Contains(p, "made90") || strings.Contains(m, "melgeek") {
		return "made90"
	}
	return "codex_micro"
}
