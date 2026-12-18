#include <errno.h>
#include <limits.h>
#include <signal.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/socket.h>
#include <sys/time.h>
#include <sys/un.h>
#include <unistd.h>

static int write_all(int fd, const char *buf, size_t len) {
  size_t off = 0;
  while (off < len) {
    ssize_t n = write(fd, buf + off, len - off);
    if (n < 0) {
      if (errno == EINTR) continue;
      return -1;
    }
    off += (size_t)n;
  }
  return 0;
}

static void resolve_fallback_script(const char *argv0, char *out, size_t out_sz) {
  out[0] = '\0';
  if (argv0 && *argv0) {
    char resolved[PATH_MAX];
    const char *base = argv0;
    if (realpath(argv0, resolved) != NULL) {
      base = resolved;
    }
    const char *marker = strstr(base, "/native/");
    if (marker != NULL) {
      size_t prefix = (size_t)(marker - base);
      const char *suffix = "/scripts/run-hook.sh";
      if (prefix + strlen(suffix) < out_sz) {
        memcpy(out, base, prefix);
        strcpy(out + prefix, suffix);
        return;
      }
    }
  }
  const char *home = getenv("HOME");
  if (home && *home) {
    snprintf(out, out_sz, "%s/.gemini/config/plugins/codex-micro-agy/scripts/run-hook.sh", home);
  }
}

int main(int argc, char **argv) {
  (void)argc;
  signal(SIGPIPE, SIG_IGN);

  char sock_path[sizeof(((struct sockaddr_un *)0)->sun_path)];
  const char *override_sock = getenv("CODEX_MICRO_HOOK_SOCK");
  if (override_sock && *override_sock) {
    snprintf(sock_path, sizeof(sock_path), "%s", override_sock);
  } else {
    const char *home = getenv("HOME");
    if (!home || !*home) {
      return 0;
    }
    int n = snprintf(sock_path, sizeof(sock_path),
                     "%s/.gemini/config/plugin_data/codex-micro-agy/hook.sock", home);
    if (n <= 0 || (size_t)n >= sizeof(sock_path)) {
      return 0;
    }
  }

  int fd = socket(AF_UNIX, SOCK_STREAM, 0);
  if (fd >= 0) {
    struct timeval snd_tv = { .tv_sec = 1, .tv_usec = 0 };
    struct timeval rcv_tv = { .tv_sec = 2, .tv_usec = 0 };
    setsockopt(fd, SOL_SOCKET, SO_SNDTIMEO, &snd_tv, sizeof(snd_tv));
    setsockopt(fd, SOL_SOCKET, SO_RCVTIMEO, &rcv_tv, sizeof(rcv_tv));

    struct sockaddr_un addr;
    memset(&addr, 0, sizeof(addr));
    addr.sun_family = AF_UNIX;
    if (strlen(sock_path) < sizeof(addr.sun_path)) {
      strcpy(addr.sun_path, sock_path);
      if (connect(fd, (struct sockaddr *)&addr, sizeof(addr)) == 0) {
        char buf[8192];
        ssize_t r;
        size_t total = 0;
        const size_t max_bytes = 2 * 1024 * 1024;
        while ((r = read(STDIN_FILENO, buf, sizeof(buf))) > 0) {
          total += (size_t)r;
          if (total <= max_bytes) {
            if (write_all(fd, buf, (size_t)r) != 0) break;
          }
        }
        shutdown(fd, SHUT_WR);
        while ((r = read(fd, buf, sizeof(buf))) > 0) {
          if (write_all(STDOUT_FILENO, buf, (size_t)r) != 0) break;
        }
        close(fd);
        return 0;
      }
    }
    close(fd);
  }

  /* Sidecar not running or socket stale: transparently fall back with stdin untouched. */
  char fallback[PATH_MAX];
  resolve_fallback_script(argv[0], fallback, sizeof(fallback));
  if (fallback[0] && access(fallback, X_OK) == 0) {
    char *exec_argv[] = { fallback, NULL };
    execv(fallback, exec_argv);
  }
  return 0;
}
