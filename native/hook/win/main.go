// Lightweight Windows hook client forwarding stdin over loopback TCP to codex-micro-agy sidecar.
// @author zhongzhaorui
package main

import (
	"encoding/json"
	"fmt"
	"io"
	"net"
	"os"
	"path/filepath"
	"time"
)

const maxPayloadBytes = 2 * 1024 * 1024

type runtimeMeta struct {
	HookTcpPort int `json:"hookTcpPort"`
}

func resolveRuntimePath() string {
	if p := os.Getenv("CODEX_MICRO_RUNTIME_PATH"); p != "" {
		return p
	}
	home, err := os.UserHomeDir()
	if err != nil || home == "" {
		home = os.Getenv("USERPROFILE")
	}
	if home == "" {
		return ""
	}
	return filepath.Join(home, ".gemini", "config", "plugin_data", "codex-micro-agy", "runtime.json")
}

func readHookPort(runtimePath string) int {
	if runtimePath == "" {
		return 0
	}
	data, err := os.ReadFile(runtimePath)
	if err != nil {
		return 0
	}
	var meta runtimeMeta
	if err := json.Unmarshal(data, &meta); err != nil {
		return 0
	}
	if meta.HookTcpPort <= 0 || meta.HookTcpPort > 65535 {
		return 0
	}
	return meta.HookTcpPort
}

func main() {
	port := readHookPort(resolveRuntimePath())
	if port == 0 {
		return
	}
	conn, err := net.DialTimeout("tcp", fmt.Sprintf("127.0.0.1:%d", port), 1*time.Second)
	if err != nil {
		return
	}
	defer conn.Close()
	_ = conn.SetDeadline(time.Now().Add(2 * time.Second))

	lr := io.LimitReader(os.Stdin, maxPayloadBytes)
	if _, err := io.Copy(conn, lr); err != nil {
		return
	}
	if tc, ok := conn.(*net.TCPConn); ok {
		_ = tc.CloseWrite()
	}
	_, _ = io.Copy(os.Stdout, conn)
}
