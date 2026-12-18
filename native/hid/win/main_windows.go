//go:build windows

// Pure-Go Windows entrypoint for codex-micro-hid.exe.
// Speaks the identical JSON-Lines stdin/stdout protocol as codex_micro_hid.m.
// @author zhongzhaorui
package main

import (
	"bufio"
	"bytes"
	"encoding/json"
	"os"
	"sync"
	"time"
)

var stdoutMu sync.Mutex

func marshalCompactJSON(v any) ([]byte, error) {
	var buf bytes.Buffer
	enc := json.NewEncoder(&buf)
	enc.SetEscapeHTML(false)
	if err := enc.Encode(v); err != nil {
		return nil, err
	}
	return bytes.TrimRight(buf.Bytes(), "\r\n"), nil
}

func emitJSON(v any) {
	line, err := marshalCompactJSON(v)
	if err != nil {
		return
	}
	stdoutMu.Lock()
	defer stdoutMu.Unlock()
	os.Stdout.Write(line)
	os.Stdout.Write([]byte{'\n'})
}

func emitStatus(mgr *hidManager, tracker *desktopStateTracker) {
	connected, dev := mgr.isMainConnected()
	frontApp, frontHost, locked, codexPid := tracker.snapshot()
	var devVal any = nil
	if connected {
		devVal = dev
	}
	emitJSON(map[string]any{
		"type":              "status",
		"connected":         connected,
		"configConnected":   mgr.isConfigConnected(),
		"inputMonitoring":   "granted",
		"accessibility":     true,
		"screenLocked":      locked,
		"frontmostApp":      frontApp,
		"frontmostBundleId": frontApp,
		"frontmostHost":     frontHost,
		"codexPid":          codexPid,
		"device":            devVal,
	})
}

func runProbeSequence(mgr *hidManager, tracker *desktopStateTracker) {
	time.Sleep(350 * time.Millisecond)
	emitStatus(mgr, tracker)
	connected, _ := mgr.isMainConnected()
	if !connected {
		emitJSON(map[string]any{"type": "probe_done", "reason": "no_matching_device"})
		return
	}
	probes := []any{
		map[string]any{"id": 1, "method": "sys.version"},
		map[string]any{"id": 2, "method": "device.status"},
		map[string]any{
			"id":     3,
			"method": "v.oai.thstatus",
			"params": []map[string]any{{"id": 0, "c": 3899638, "b": 0.5, "e": 1, "s": 0.5, "sk": 0, "sa": 0}},
		},
	}
	for _, req := range probes {
		time.Sleep(150 * time.Millisecond)
		err := mgr.sendRPC(req, false)
		var errVal any = nil
		if err != nil {
			errVal = err.Error()
		}
		emitJSON(map[string]any{
			"type":  "probe_tx",
			"ok":    err == nil,
			"req":   req,
			"error": errVal,
		})
	}
	time.Sleep(1300 * time.Millisecond)
	_ = mgr.sendRPC(map[string]any{
		"id":     4,
		"method": "v.oai.thstatus",
		"params": []map[string]any{{"id": 0, "c": 0, "b": 0.0, "e": 0, "s": 0.5, "sk": 0, "sa": 0}},
	}, false)
	time.Sleep(600 * time.Millisecond)
	emitJSON(map[string]any{"type": "probe_done"})
}

func runProbeKeymapSequence(mgr *hidManager, tracker *desktopStateTracker) {
	time.Sleep(350 * time.Millisecond)
	emitStatus(mgr, tracker)
	if !mgr.isConfigConnected() {
		emitJSON(map[string]any{"type": "probe_keymap_done", "reason": "no_0xff60_device"})
		return
	}
	mgr.startMade90KeymapRead()
	time.Sleep(2200 * time.Millisecond)
	mgr.mu.Lock()
	count := len(mgr.parser.entries)
	mgr.mu.Unlock()
	emitJSON(map[string]any{"type": "probe_keymap_done", "count": count})
}

func handleStdinCommand(mgr *hidManager, tracker *desktopStateTracker, rawLine string) {
	var cmd map[string]any
	if err := json.Unmarshal([]byte(rawLine), &cmd); err != nil {
		return
	}
	action, _ := cmd["cmd"].(string)
	switch action {
	case "status":
		emitStatus(mgr, tracker)
	case "read_made90_keymap":
		go mgr.startMade90KeymapRead()
	case "send_rpc":
		jsonObj, ok := cmd["json"]
		if !ok || jsonObj == nil {
			return
		}
		rawMode, _ := cmd["rawMode"].(bool)
		go func() {
			if err := mgr.sendRPC(jsonObj, rawMode); err != nil {
				emitJSON(map[string]any{"type": "cmd_error", "cmd": "send_rpc", "error": err.Error()})
			}
		}()
	case "activate_app":
		name, _ := cmd["name"].(string)
		go activateApp(name)
	case "keystroke":
		kc, ok := cmd["keyCode"].(float64)
		if !ok {
			return
		}
		var flags []string
		if arr, ok := cmd["flags"].([]any); ok {
			for _, f := range arr {
				if s, ok := f.(string); ok {
					flags = append(flags, s)
				}
			}
		}
		go sendKeystroke(uint16(kc), flags)
	case "scroll":
		dyF, _ := cmd["deltaY"].(float64)
		dxF, _ := cmd["deltaX"].(float64)
		go sendScroll(int32(dxF), int32(dyF))
	case "paste_text":
		text, _ := cmd["text"].(string)
		submit, _ := cmd["submit"].(bool)
		go pasteText(text, submit)
	}
}

func main() {
	var probeMode, probeKeymap, rawFrame bool
	for _, arg := range os.Args[1:] {
		switch arg {
		case "--probe":
			probeMode = true
		case "--probe-keymap":
			probeKeymap = true
		case "--raw-frame":
			rawFrame = true
		}
	}

	tracker := newDesktopStateTracker()
	mgr := newHIDManager(probeMode, probeKeymap, rawFrame)
	defer mgr.closeAll()

	mgr.startHotplugScanner()
	tracker.start(mgr.stopCh)

	if probeMode {
		runProbeSequence(mgr, tracker)
		return
	}
	if probeKeymap {
		runProbeKeymapSequence(mgr, tracker)
		return
	}

	emitStatus(mgr, tracker)
	scanner := bufio.NewScanner(os.Stdin)
	scanner.Buffer(make([]byte, 64*1024), 4*1024*1024)
	for scanner.Scan() {
		line := scanner.Text()
		if line != "" {
			handleStdinCommand(mgr, tracker, line)
		}
	}
}
