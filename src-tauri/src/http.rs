use std::collections::HashMap;
use std::net::Ipv4Addr;
use std::time::Duration;

use reqwest::header::{HeaderMap, HeaderName, HeaderValue};
use reqwest::redirect::Policy;
use serde::Serialize;
use url::{Host, Url};

pub const MIN_TIMEOUT_MS: u64 = 1_000;
pub const DEFAULT_TIMEOUT_MS: u64 = 60_000;
pub const MAX_TIMEOUT_MS: u64 = 120_000;
pub const MAX_RESPONSE_BYTES: usize = 8 * 1024 * 1024;

#[derive(Debug, Serialize)]
pub struct HttpResponse {
    pub status: u16,
    pub headers: HashMap<String, String>,
    pub body: String,
}

#[derive(Debug, Serialize, PartialEq, Eq)]
pub struct HttpError {
    pub kind: &'static str,
    pub message: String,
}

impl HttpError {
    pub fn network(msg: impl Into<String>) -> Self {
        Self {
            kind: "network",
            message: msg.into(),
        }
    }

    pub fn timeout(msg: impl Into<String>) -> Self {
        Self {
            kind: "timeout",
            message: msg.into(),
        }
    }

    pub fn blocked(msg: impl Into<String>) -> Self {
        Self {
            kind: "blocked",
            message: msg.into(),
        }
    }

    pub fn too_large(msg: impl Into<String>) -> Self {
        Self {
            kind: "too_large",
            message: msg.into(),
        }
    }
}

pub struct HttpClient {
    proxied: reqwest::Client,
    direct: reqwest::Client,
}

impl HttpClient {
    #[allow(deprecated)]
    pub fn new() -> Self {
        let _ = rustls::crypto::ring::default_provider().install_default();
        let proxied = reqwest::Client::builder()
            .redirect(Policy::none())
            .build()
            .expect("failed to build HTTP client");
        let direct = reqwest::Client::builder()
            .redirect(Policy::none())
            .no_proxy()
            .build()
            .expect("failed to build direct HTTP client");
        Self { proxied, direct }
    }

    fn client_for(&self, url: &Url) -> &reqwest::Client {
        if url.scheme() == "http" {
            &self.direct
        } else {
            &self.proxied
        }
    }

    #[cfg(test)]
    #[allow(deprecated)]
    fn with_proxy_for_test(proxy_url: &str) -> Self {
        let _ = rustls::crypto::ring::default_provider().install_default();
        let proxied = reqwest::Client::builder()
            .redirect(Policy::none())
            .proxy(reqwest::Proxy::all(proxy_url).expect("invalid test proxy URL"))
            .build()
            .expect("failed to build proxied test HTTP client");
        let direct = reqwest::Client::builder()
            .redirect(Policy::none())
            .no_proxy()
            .build()
            .expect("failed to build direct HTTP client");
        Self { proxied, direct }
    }
}

impl Default for HttpClient {
    fn default() -> Self {
        Self::new()
    }
}

pub fn clamp_timeout_ms(timeout_ms: Option<u64>) -> u64 {
    timeout_ms
        .unwrap_or(DEFAULT_TIMEOUT_MS)
        .clamp(MIN_TIMEOUT_MS, MAX_TIMEOUT_MS)
}

fn extract_raw_authority(trimmed: &str) -> Option<&str> {
    let after_scheme = trimmed.split_once("://")?.1;
    let end = after_scheme
        .find(['/', '?', '#'])
        .unwrap_or(after_scheme.len());
    Some(&after_scheme[..end])
}

fn extract_raw_host(authority: &str) -> &str {
    if authority.starts_with('[') {
        if let Some(end) = authority.find(']') {
            return &authority[..=end];
        }
        return authority;
    }
    authority.split(':').next().unwrap_or(authority)
}

pub fn validate_url(raw: &str) -> Result<Url, HttpError> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Err(HttpError::blocked("Empty URL is not allowed."));
    }

    let authority = extract_raw_authority(trimmed)
        .ok_or_else(|| HttpError::blocked("URL must include a scheme and host."))?;
    if authority.contains('@') {
        return Err(HttpError::blocked("Userinfo in URL is not allowed."));
    }

    let parsed = Url::parse(trimmed).map_err(|_| HttpError::blocked("Invalid URL."))?;
    if !parsed.username().is_empty() || parsed.password().is_some() {
        return Err(HttpError::blocked("Userinfo in URL is not allowed."));
    }

    match parsed.scheme() {
        "https" => {
            if parsed.host().is_none() {
                return Err(HttpError::blocked("HTTPS URL must include a host."));
            }
            Ok(parsed)
        }
        "http" => {
            let raw_host = extract_raw_host(authority);
            let is_exact_loopback = raw_host.eq_ignore_ascii_case("localhost")
                || raw_host == "127.0.0.1"
                || raw_host == "[::1]";
            let parsed_loopback = match parsed.host() {
                Some(Host::Domain(d)) => d.eq_ignore_ascii_case("localhost"),
                Some(Host::Ipv4(ip)) => ip == Ipv4Addr::LOCALHOST,
                Some(Host::Ipv6(ip)) => ip.is_loopback(),
                None => false,
            };
            if is_exact_loopback && parsed_loopback {
                Ok(parsed)
            } else {
                Err(HttpError::blocked(
                    "HTTP is only allowed for localhost, 127.0.0.1, or [::1].",
                ))
            }
        }
        _ => Err(HttpError::blocked(
            "Only https:// and local http:// URLs are allowed.",
        )),
    }
}

pub fn validate_method(method: &str) -> Result<reqwest::Method, HttpError> {
    match method.trim().to_ascii_uppercase().as_str() {
        "GET" => Ok(reqwest::Method::GET),
        "POST" => Ok(reqwest::Method::POST),
        _ => Err(HttpError::blocked("Only GET and POST methods are allowed.")),
    }
}

fn build_headers(headers: Option<HashMap<String, String>>) -> Result<HeaderMap, HttpError> {
    let mut map = HeaderMap::new();
    let Some(headers) = headers else {
        return Ok(map);
    };
    for (k, v) in headers {
        let lower = k.to_ascii_lowercase();
        if lower == "origin" || lower == "host" {
            continue;
        }
        let name = HeaderName::from_bytes(k.as_bytes())
            .map_err(|_| HttpError::blocked("Invalid request header name."))?;
        if map.contains_key(&name) {
            return Err(HttpError::blocked("Duplicate request header name."));
        }
        let value = HeaderValue::from_str(&v)
            .map_err(|_| HttpError::blocked("Invalid request header value."))?;
        map.insert(name, value);
    }
    Ok(map)
}

pub async fn send_request(
    client: &HttpClient,
    url: &str,
    method: &str,
    headers: Option<HashMap<String, String>>,
    body: Option<String>,
    timeout_ms: Option<u64>,
    max_bytes: usize,
) -> Result<HttpResponse, HttpError> {
    let parsed_url = validate_url(url)?;
    let req_method = validate_method(method)?;
    let header_map = build_headers(headers)?;
    let timeout = Duration::from_millis(clamp_timeout_ms(timeout_ms));

    let mut builder = client
        .client_for(&parsed_url)
        .request(req_method.clone(), parsed_url)
        .headers(header_map)
        .timeout(timeout);

    if req_method == reqwest::Method::POST {
        if let Some(b) = body {
            builder = builder.body(b);
        }
    }

    let mut resp = builder.send().await.map_err(|err| {
        if err.is_timeout() {
            HttpError::timeout("Request timed out.")
        } else {
            HttpError::network("Network request failed.")
        }
    })?;

    let status = resp.status().as_u16();
    let mut resp_headers: HashMap<String, String> = HashMap::new();
    for (name, value) in resp.headers() {
        if let Ok(val_str) = value.to_str() {
            let key = name.as_str().to_ascii_lowercase();
            resp_headers
                .entry(key)
                .and_modify(|existing| {
                    existing.push_str(", ");
                    existing.push_str(val_str);
                })
                .or_insert_with(|| val_str.to_string());
        }
    }

    if resp.content_length().is_some_and(|n| n > max_bytes as u64) {
        return Err(HttpError::too_large("Response exceeded 8 MB limit."));
    }

    let mut buf: Vec<u8> = Vec::new();
    while let Some(chunk) = resp.chunk().await.map_err(|err| {
        if err.is_timeout() {
            HttpError::timeout("Request timed out.")
        } else {
            HttpError::network("Network request failed.")
        }
    })? {
        if buf.len().saturating_add(chunk.len()) > max_bytes {
            return Err(HttpError::too_large("Response exceeded 8 MB limit."));
        }
        buf.extend_from_slice(&chunk);
    }

    Ok(HttpResponse {
        status,
        headers: resp_headers,
        body: String::from_utf8_lossy(&buf).into_owned(),
    })
}

#[tauri::command(rename_all = "snake_case")]
pub async fn http_request(
    state: tauri::State<'_, HttpClient>,
    url: String,
    method: String,
    headers: Option<HashMap<String, String>>,
    body: Option<String>,
    timeout_ms: Option<u64>,
) -> Result<HttpResponse, HttpError> {
    send_request(
        &state,
        &url,
        &method,
        headers,
        body,
        timeout_ms,
        MAX_RESPONSE_BYTES,
    )
    .await
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::atomic::{AtomicUsize, Ordering};
    use std::sync::Arc;
    use tokio::io::{AsyncReadExt, AsyncWriteExt};
    use tokio::net::TcpListener;

    #[test]
    fn url_policy_allows_expected_urls() {
        let allowed = [
            "https://generativelanguage.googleapis.com/v1beta/models/gemini:generateContent",
            "https://api.openai.com/v1/chat/completions",
            "http://localhost:20128/v1/chat/completions",
            "http://LOCALHOST:20128/v1",
            "http://127.0.0.1:20128/v1",
            "http://[::1]:20128/v1",
        ];
        for url in allowed {
            assert!(validate_url(url).is_ok(), "expected allowed: {url}");
        }
    }

    #[test]
    fn url_policy_rejects_disallowed_urls() {
        let rejected = [
            "",
            "   ",
            "not-a-url",
            "file:///C:/secret.txt",
            "ftp://example.com/file",
            "http://example.com/v1",
            "http://localhost.evil.com/v1",
            "http://evil.localhost/v1",
            "http://127.0.0.1.nip.io/v1",
            "http://127.0.0.2/v1",
            "http://localhost./v1",
            "http://2130706433/v1",
            "http://0x7f.1/v1",
            "http://017700000001/v1",
            "http://localhost%2e/v1",
            "http://[::ffff:127.0.0.1]/v1",
            "http://localhost@evil.com/v1",
            "http://user:pass@localhost:20128/v1",
            "http://@localhost:20128/v1",
            "https://user@api.openai.com/v1",
        ];
        for url in rejected {
            let err = validate_url(url).expect_err(&format!("expected rejected: {url}"));
            assert_eq!(err.kind, "blocked");
        }
    }

    #[test]
    fn method_validation_allows_only_get_and_post() {
        assert_eq!(validate_method("GET").unwrap(), reqwest::Method::GET);
        assert_eq!(validate_method("post").unwrap(), reqwest::Method::POST);
        for bad in ["PUT", "DELETE", "PATCH", "HEAD", ""] {
            assert_eq!(validate_method(bad).unwrap_err().kind, "blocked");
        }
    }

    #[test]
    fn timeout_clamping_stays_within_bounds() {
        assert_eq!(clamp_timeout_ms(None), DEFAULT_TIMEOUT_MS);
        assert_eq!(clamp_timeout_ms(Some(100)), MIN_TIMEOUT_MS);
        assert_eq!(clamp_timeout_ms(Some(5_000)), 5_000);
        assert_eq!(clamp_timeout_ms(Some(999_999)), MAX_TIMEOUT_MS);
    }

    async fn read_http_request(stream: &mut tokio::net::TcpStream) -> String {
        let mut buf = vec![0u8; 8192];
        let mut total = 0;
        loop {
            let n = stream.read(&mut buf[total..]).await.unwrap();
            if n == 0 {
                break;
            }
            total += n;
            if buf[..total].windows(4).any(|w| w == b"\r\n\r\n") {
                break;
            }
        }
        String::from_utf8_lossy(&buf[..total]).into_owned()
    }

    #[tokio::test]
    async fn echo_server_has_no_origin_preserves_auth_headers_and_does_not_follow_302() {
        let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let addr = listener.local_addr().unwrap();
        let hits = Arc::new(AtomicUsize::new(0));
        let hits_srv = Arc::clone(&hits);

        tokio::spawn(async move {
            for i in 0..3 {
                let (mut sock, _) = listener.accept().await.unwrap();
                hits_srv.fetch_add(1, Ordering::SeqCst);
                let raw = read_http_request(&mut sock).await;
                let lower = raw.to_ascii_lowercase();
                assert!(
                    !lower.contains("\norigin:"),
                    "request must NOT contain Origin header, got:\n{raw}"
                );
                if i == 0 {
                    assert!(lower.contains("x-api-key: secret-xapi"));
                    let resp =
                        "HTTP/1.1 200 OK\r\nContent-Length: 2\r\nConnection: close\r\n\r\nok";
                    sock.write_all(resp.as_bytes()).await.unwrap();
                } else if i == 1 {
                    assert!(lower.contains("authorization: bearer secret-bearer"));
                    let resp =
                        "HTTP/1.1 200 OK\r\nContent-Length: 2\r\nConnection: close\r\n\r\nok";
                    sock.write_all(resp.as_bytes()).await.unwrap();
                } else {
                    let resp = "HTTP/1.1 302 Found\r\nLocation: /redirected\r\nContent-Length: 0\r\nConnection: close\r\n\r\n";
                    sock.write_all(resp.as_bytes()).await.unwrap();
                }
            }
        });

        let client = HttpClient::new();
        let url = format!("http://127.0.0.1:{}/v1/chat/completions", addr.port());

        let mut h1 = HashMap::new();
        h1.insert("x-api-key".into(), "secret-xapi".into());
        let r1 = send_request(
            &client,
            &url,
            "POST",
            Some(h1),
            Some("{}".into()),
            None,
            MAX_RESPONSE_BYTES,
        )
        .await
        .unwrap();
        assert_eq!(r1.status, 200);

        let mut h2 = HashMap::new();
        h2.insert("Authorization".into(), "Bearer secret-bearer".into());
        let r2 = send_request(
            &client,
            &url,
            "POST",
            Some(h2),
            Some("{}".into()),
            None,
            MAX_RESPONSE_BYTES,
        )
        .await
        .unwrap();
        assert_eq!(r2.status, 200);

        let r3 = send_request(&client, &url, "GET", None, None, None, MAX_RESPONSE_BYTES)
            .await
            .unwrap();
        assert_eq!(r3.status, 302);
        assert_eq!(hits.load(Ordering::SeqCst), 3);
    }

    #[tokio::test]
    async fn response_cap_enforced_for_content_length_and_streaming() {
        let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let addr = listener.local_addr().unwrap();

        tokio::spawn(async move {
            for i in 0..2 {
                let (mut sock, _) = listener.accept().await.unwrap();
                let _ = read_http_request(&mut sock).await;
                if i == 0 {
                    let body = "1234567890";
                    let resp = format!(
                        "HTTP/1.1 200 OK\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
                        body.len(),
                        body
                    );
                    sock.write_all(resp.as_bytes()).await.unwrap();
                } else {
                    let body = "12345678901";
                    let resp = format!("HTTP/1.1 200 OK\r\nConnection: close\r\n\r\n{}", body);
                    sock.write_all(resp.as_bytes()).await.unwrap();
                }
            }
        });

        let client = HttpClient::new();
        let url = format!("http://127.0.0.1:{}/cap", addr.port());

        let ok = send_request(&client, &url, "GET", None, None, None, 10)
            .await
            .unwrap();
        assert_eq!(ok.body, "1234567890");

        let err = send_request(&client, &url, "GET", None, None, None, 10)
            .await
            .unwrap_err();
        assert_eq!(err.kind, "too_large");
    }

    #[tokio::test]
    async fn loopback_http_bypasses_proxy() {
        let echo_listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let echo_addr = echo_listener.local_addr().unwrap();

        let spy_listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let spy_addr = spy_listener.local_addr().unwrap();
        let spy_hits = Arc::new(AtomicUsize::new(0));
        let spy_hits_srv = Arc::clone(&spy_hits);

        tokio::spawn(async move {
            if let Ok((mut sock, _)) = echo_listener.accept().await {
                let _ = read_http_request(&mut sock).await;
                let resp = "HTTP/1.1 200 OK\r\nContent-Length: 2\r\nConnection: close\r\n\r\nok";
                let _ = sock.write_all(resp.as_bytes()).await;
            }
        });

        tokio::spawn(async move {
            while let Ok((mut sock, _)) = spy_listener.accept().await {
                spy_hits_srv.fetch_add(1, Ordering::SeqCst);
                let _ = read_http_request(&mut sock).await;
                let resp = "HTTP/1.1 502 Bad Gateway\r\nContent-Length: 5\r\nConnection: close\r\n\r\nproxy";
                let _ = sock.write_all(resp.as_bytes()).await;
            }
        });

        let proxy_url = format!("http://127.0.0.1:{}", spy_addr.port());
        let client = HttpClient::with_proxy_for_test(&proxy_url);
        let echo_url = format!("http://127.0.0.1:{}/v1/chat/completions", echo_addr.port());

        let resp = send_request(
            &client,
            &echo_url,
            "GET",
            None,
            None,
            None,
            MAX_RESPONSE_BYTES,
        )
        .await
        .unwrap();
        assert_eq!(resp.status, 200);
        assert_eq!(resp.body, "ok");
        assert_eq!(spy_hits.load(Ordering::SeqCst), 0);
    }

    #[test]
    fn build_headers_rejects_case_insensitive_duplicates() {
        let mut h = HashMap::new();
        h.insert("Authorization".into(), "Bearer a".into());
        h.insert("authorization".into(), "Bearer b".into());
        let err = build_headers(Some(h)).unwrap_err();
        assert_eq!(err.kind, "blocked");
    }

    #[test]
    fn build_headers_rejects_crlf_values() {
        for bad in ["abc\r\nX-Injected: 1", "a\nb"] {
            let mut h = HashMap::new();
            h.insert("x-api-key".into(), bad.into());
            let err = build_headers(Some(h)).unwrap_err();
            assert_eq!(err.kind, "blocked");
        }
    }

    #[tokio::test]
    async fn send_request_strips_origin_and_host_headers() {
        let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let addr = listener.local_addr().unwrap();

        tokio::spawn(async move {
            if let Ok((mut sock, _)) = listener.accept().await {
                let raw = read_http_request(&mut sock).await;
                let lower = raw.to_ascii_lowercase();
                assert!(
                    !lower.contains("\norigin:"),
                    "Origin must be stripped: {raw}"
                );
                assert!(
                    !lower.contains("evil.example"),
                    "Host must be stripped: {raw}"
                );
                assert!(lower.contains(&format!("\nhost: 127.0.0.1:{}", addr.port())));
                let resp = "HTTP/1.1 200 OK\r\nContent-Length: 2\r\nConnection: close\r\n\r\nok";
                let _ = sock.write_all(resp.as_bytes()).await;
            }
        });

        let client = HttpClient::new();
        let url = format!("http://127.0.0.1:{}/v1/test", addr.port());
        let mut h = HashMap::new();
        h.insert("Origin".into(), "https://evil.example".into());
        h.insert("Host".into(), "evil.example".into());

        let resp = send_request(
            &client,
            &url,
            "GET",
            Some(h),
            None,
            None,
            MAX_RESPONSE_BYTES,
        )
        .await
        .unwrap();
        assert_eq!(resp.status, 200);
    }

    #[tokio::test]
    async fn send_request_times_out_when_server_never_answers() {
        let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let addr = listener.local_addr().unwrap();

        tokio::spawn(async move {
            if let Ok((_sock, _)) = listener.accept().await {
                tokio::time::sleep(Duration::from_secs(5)).await;
            }
        });

        let client = HttpClient::new();
        let url = format!("http://127.0.0.1:{}/slow", addr.port());
        let err = send_request(
            &client,
            &url,
            "GET",
            None,
            None,
            Some(1),
            MAX_RESPONSE_BYTES,
        )
        .await
        .unwrap_err();
        assert_eq!(err.kind, "timeout");
    }
}
