use serde::Serialize;
use std::cmp::Ordering;
use std::fs::File;
use std::io::Write;
use std::path::Path;
#[cfg(not(windows))]
use std::io::Read;
#[cfg(not(windows))]
use std::time::Duration;
use tauri::AppHandle;
use tauri_plugin_opener::OpenerExt;

const RELEASES_LATEST: &str = "https://api.github.com/repos/licc168/floatshot/releases/latest";
const RELEASES_PAGE: &str = "https://github.com/licc168/floatshot/releases/latest";
const USER_AGENT: &str = "FloatShot-Updater";

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateCheck {
    pub current: String,
    pub latest: Option<String>,
    pub available: bool,
    pub download_url: Option<String>,
    pub release_url: Option<String>,
    pub asset_name: Option<String>,
    pub error: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DownloadResult {
    pub path: String,
    pub opened: bool,
}

#[tauri::command]
pub fn app_version(app: AppHandle) -> String {
    app.package_info().version.to_string()
}

#[tauri::command]
pub async fn check_for_update(app: AppHandle) -> Result<UpdateCheck, String> {
    let current = app.package_info().version.to_string();
    tauri::async_runtime::spawn_blocking(move || check_latest(current))
        .await
        .map_err(|error| error.to_string())?
}

#[tauri::command]
pub async fn download_update(
    app: AppHandle,
    url: String,
    file_name: Option<String>,
) -> Result<DownloadResult, String> {
    let opener = app.clone();
    let result = tauri::async_runtime::spawn_blocking(move || download_installer(&url, file_name.as_deref()))
        .await
        .map_err(|error| error.to_string())??;
    let opened = opener
        .opener()
        .open_path(result.clone(), None::<&str>)
        .is_ok();
    Ok(DownloadResult {
        path: result,
        opened,
    })
}

#[tauri::command]
pub fn open_release_page(app: AppHandle) -> Result<(), String> {
    app.opener()
        .open_url(RELEASES_PAGE, None::<&str>)
        .map_err(|error| error.to_string())
}

fn check_latest(current: String) -> Result<UpdateCheck, String> {
    match fetch_latest_release() {
        Ok(release) => {
            let latest = strip_v(&release.tag_name).to_string();
            let available = is_newer(&latest, &current);
            let asset = if available {
                pick_asset(&release.assets)
            } else {
                None
            };
            Ok(UpdateCheck {
                current,
                latest: Some(latest),
                available,
                download_url: asset.as_ref().map(|row| row.browser_download_url.clone()),
                release_url: Some(release.html_url),
                asset_name: asset.map(|row| row.name),
                error: None,
            })
        }
        Err(error) => Ok(UpdateCheck {
            current,
            latest: None,
            available: false,
            download_url: None,
            release_url: Some(RELEASES_PAGE.to_string()),
            asset_name: None,
            error: Some(error),
        }),
    }
}

#[derive(Debug, serde::Deserialize)]
struct GhRelease {
    tag_name: String,
    html_url: String,
    assets: Vec<GhAsset>,
}

#[derive(Debug, Clone, serde::Deserialize)]
struct GhAsset {
    name: String,
    browser_download_url: String,
}

fn fetch_latest_release() -> Result<GhRelease, String> {
    let (status, body) = http_get_text(RELEASES_LATEST)?;
    if !(200..300).contains(&status) {
        return Err(format!("GitHub 返回 HTTP {status}"));
    }
    serde_json::from_str(&body).map_err(|error| format!("解析发布信息失败：{error}"))
}

fn pick_asset(assets: &[GhAsset]) -> Option<GhAsset> {
    preferred_names().into_iter().find_map(|needle| {
        assets
            .iter()
            .find(|asset| asset.name.to_ascii_lowercase().contains(needle))
            .cloned()
    })
}

fn preferred_names() -> Vec<&'static str> {
    #[cfg(all(windows, target_arch = "x86_64"))]
    {
        vec!["_x64-setup.exe", "_x64_en-us.msi", ".msi", ".exe"]
    }
    #[cfg(all(target_os = "macos", target_arch = "aarch64"))]
    {
        vec!["_aarch64.dmg", "aarch64.dmg", ".dmg"]
    }
    #[cfg(all(target_os = "macos", target_arch = "x86_64"))]
    {
        vec!["_x64.dmg", "x64.dmg", ".dmg"]
    }
    #[cfg(not(any(
        all(windows, target_arch = "x86_64"),
        all(target_os = "macos", target_arch = "aarch64"),
        all(target_os = "macos", target_arch = "x86_64")
    )))]
    {
        vec![".exe", ".msi", ".dmg"]
    }
}

fn download_installer(url: &str, file_name: Option<&str>) -> Result<String, String> {
    let name = file_name
        .map(str::to_string)
        .or_else(|| url_file_name(url))
        .unwrap_or_else(|| "FloatShot-setup.bin".into());
    let dest = std::env::temp_dir().join("FloatShot-update").join(&name);
    if let Some(parent) = dest.parent() {
        std::fs::create_dir_all(parent).map_err(|error| error.to_string())?;
    }
    let (status, bytes) = http_get_bytes(url)?;
    if !(200..300).contains(&status) {
        return Err(format!("下载失败 HTTP {status}"));
    }
    if bytes.len() < 64 * 1024 {
        return Err("下载的安装包过小，请稍后重试或打开发布页".into());
    }
    let mut file = File::create(&dest).map_err(|error| error.to_string())?;
    file.write_all(&bytes).map_err(|error| error.to_string())?;
    Ok(dest.to_string_lossy().into_owned())
}

fn url_file_name(url: &str) -> Option<String> {
    let path = url.split('?').next()?;
    Path::new(path)
        .file_name()
        .map(|name| name.to_string_lossy().into_owned())
        .filter(|name| !name.is_empty())
}

pub fn strip_v(tag: &str) -> &str {
    tag.trim().trim_start_matches(['v', 'V'])
}

pub fn is_newer(latest: &str, current: &str) -> bool {
    compare_semver(strip_v(latest), strip_v(current)) == Ordering::Greater
}

fn compare_semver(a: &str, b: &str) -> Ordering {
    let parse = |value: &str| {
        let core = value.split('-').next().unwrap_or(value);
        let mut parts = core.split('.');
        let major = parts.next().and_then(|part| part.parse::<u64>().ok()).unwrap_or(0);
        let minor = parts.next().and_then(|part| part.parse::<u64>().ok()).unwrap_or(0);
        let patch = parts.next().and_then(|part| part.parse::<u64>().ok()).unwrap_or(0);
        let pre = value.split_once('-').map(|(_, rest)| rest.to_string());
        (major, minor, patch, pre)
    };
    let (am, an, ap, apre) = parse(a);
    let (bm, bn, bp, bpre) = parse(b);
    match (am, an, ap).cmp(&(bm, bn, bp)) {
        Ordering::Equal => match (&apre, &bpre) {
            (None, None) => Ordering::Equal,
            (None, Some(_)) => Ordering::Greater,
            (Some(_), None) => Ordering::Less,
            (Some(left), Some(right)) => left.cmp(right),
        },
        other => other,
    }
}

fn http_get_text(url: &str) -> Result<(u32, String), String> {
    let (status, bytes) = http_get_bytes(url)?;
    Ok((status, String::from_utf8_lossy(&bytes).into_owned()))
}

fn http_get_bytes(url: &str) -> Result<(u32, Vec<u8>), String> {
    #[cfg(windows)]
    {
        winhttp_get(url)
    }
    #[cfg(not(windows))]
    {
        ureq_get(url)
    }
}

#[cfg(not(windows))]
fn ureq_get(url: &str) -> Result<(u32, Vec<u8>), String> {
    let mut builder = ureq::AgentBuilder::new().timeout(Duration::from_secs(60));
    if let Some(proxy) = env_proxy().and_then(|value| ureq::Proxy::new(value).ok()) {
        builder = builder.proxy(proxy);
    }
    let agent = builder.build();
    let response = agent
        .get(url)
        .set("User-Agent", USER_AGENT)
        .set("Accept", "application/octet-stream, application/json")
        .call()
        .map_err(|error| format!("连不上更新服务：{error}"))?;
    let status = u32::from(response.status());
    let mut bytes = Vec::new();
    response
        .into_reader()
        .read_to_end(&mut bytes)
        .map_err(|error| error.to_string())?;
    Ok((status, bytes))
}

#[cfg(not(windows))]
fn env_proxy() -> Option<String> {
    let value = std::env::var("HTTPS_PROXY")
        .or_else(|_| std::env::var("https_proxy"))
        .or_else(|_| std::env::var("ALL_PROXY"))
        .or_else(|_| std::env::var("all_proxy"))
        .ok()?;
    let raw = value.trim();
    if raw.is_empty() {
        return None;
    }
    if raw.contains("://") {
        Some(raw.to_string())
    } else {
        Some(format!("http://{raw}"))
    }
}

#[cfg(windows)]
fn windows_proxy() -> Option<String> {
    use winreg::enums::HKEY_CURRENT_USER;
    use winreg::RegKey;
    let settings = RegKey::predef(HKEY_CURRENT_USER)
        .open_subkey("Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings")
        .ok()?;
    let enabled: u32 = settings.get_value("ProxyEnable").unwrap_or(0);
    if enabled == 0 {
        return None;
    }
    let server: String = settings.get_value("ProxyServer").ok()?;
    let raw = server.trim();
    if raw.is_empty() {
        return None;
    }
    let server = if raw.contains('=') {
        raw.split(';').find_map(|part| {
            let (key, value) = part.split_once('=')?;
            (key.eq_ignore_ascii_case("https") || key.eq_ignore_ascii_case("http")).then_some(value.trim())
        })?
    } else {
        raw
    };
    if server.contains("://") {
        Some(server.to_string())
    } else {
        Some(format!("http://{server}"))
    }
}

#[cfg(windows)]
fn winhttp_get(url: &str) -> Result<(u32, Vec<u8>), String> {
    use windows::core::{w, PCWSTR};
    use windows::Win32::Networking::WinHttp::{
        WinHttpAddRequestHeaders, WinHttpCloseHandle, WinHttpConnect, WinHttpOpen, WinHttpOpenRequest,
        WinHttpQueryDataAvailable, WinHttpQueryHeaders, WinHttpReadData, WinHttpReceiveResponse, WinHttpSendRequest,
        WinHttpSetTimeouts, WINHTTP_ACCESS_TYPE_AUTOMATIC_PROXY, WINHTTP_ACCESS_TYPE_NAMED_PROXY,
        WINHTTP_ADDREQ_FLAG_ADD, WINHTTP_FLAG_SECURE, WINHTTP_QUERY_FLAG_NUMBER, WINHTTP_QUERY_STATUS_CODE,
    };

    struct Handle(*mut core::ffi::c_void);
    impl Drop for Handle {
        fn drop(&mut self) {
            if !self.0.is_null() {
                unsafe {
                    let _ = WinHttpCloseHandle(self.0);
                }
            }
        }
    }

    let (https, host, port, path) = split_http_url(url)?;
    let host_w = utf16(&host);
    let path_w = utf16(&path);
    let verb_w = utf16("GET");
    let proxy = windows_proxy().unwrap_or_default();
    let proxy_host = proxy
        .trim_start_matches("http://")
        .trim_start_matches("https://")
        .trim_end_matches('/')
        .to_string();
    let proxy_w = utf16(&proxy_host);

    unsafe {
        let session = Handle(if proxy_host.is_empty() {
            WinHttpOpen(
                w!("FloatShot"),
                WINHTTP_ACCESS_TYPE_AUTOMATIC_PROXY,
                PCWSTR::null(),
                PCWSTR::null(),
                0,
            )
        } else {
            WinHttpOpen(
                w!("FloatShot"),
                WINHTTP_ACCESS_TYPE_NAMED_PROXY,
                PCWSTR(proxy_w.as_ptr()),
                PCWSTR::null(),
                0,
            )
        });
        if session.0.is_null() {
            return Err("无法打开网络连接".into());
        }
        WinHttpSetTimeouts(session.0, 8000, 10000, 30000, 120000).map_err(|error| error.to_string())?;
        let connect = Handle(WinHttpConnect(session.0, PCWSTR(host_w.as_ptr()), port, 0));
        if connect.0.is_null() {
            return Err(format!("连不上 {host}"));
        }
        let flags = if https {
            WINHTTP_FLAG_SECURE
        } else {
            windows::Win32::Networking::WinHttp::WINHTTP_OPEN_REQUEST_FLAGS(0)
        };
        let request = Handle(WinHttpOpenRequest(
            connect.0,
            PCWSTR(verb_w.as_ptr()),
            PCWSTR(path_w.as_ptr()),
            PCWSTR::null(),
            PCWSTR::null(),
            std::ptr::null(),
            flags,
        ));
        if request.0.is_null() {
            return Err("无法创建请求".into());
        }
        let headers = format!(
            "User-Agent: {USER_AGENT}\r\nAccept: application/octet-stream, application/json\r\n"
        );
        let headers_w: Vec<u16> = headers.encode_utf16().collect();
        WinHttpAddRequestHeaders(request.0, &headers_w, WINHTTP_ADDREQ_FLAG_ADD)
            .map_err(|error| error.to_string())?;
        WinHttpSendRequest(request.0, None, None, 0, 0, 0).map_err(|error| error.to_string())?;
        WinHttpReceiveResponse(request.0, std::ptr::null_mut()).map_err(|error| error.to_string())?;
        let mut status = 0u32;
        let mut size = 4u32;
        let mut index = 0u32;
        WinHttpQueryHeaders(
            request.0,
            WINHTTP_QUERY_STATUS_CODE | WINHTTP_QUERY_FLAG_NUMBER,
            PCWSTR::null(),
            Some(&mut status as *mut u32 as *mut _),
            &mut size,
            &mut index,
        )
        .map_err(|error| error.to_string())?;
        let mut bytes = Vec::new();
        loop {
            let mut available = 0u32;
            WinHttpQueryDataAvailable(request.0, &mut available).map_err(|error| error.to_string())?;
            if available == 0 {
                break;
            }
            let mut chunk = vec![0u8; available as usize];
            let mut read = 0u32;
            WinHttpReadData(request.0, chunk.as_mut_ptr() as *mut _, available, &mut read)
                .map_err(|error| error.to_string())?;
            chunk.truncate(read as usize);
            bytes.extend_from_slice(&chunk);
        }
        Ok((status, bytes))
    }
}

#[cfg(windows)]
fn split_http_url(url: &str) -> Result<(bool, String, u16, String), String> {
    let (scheme, rest) = url
        .split_once("://")
        .ok_or_else(|| format!("无效的地址：{url}"))?;
    let https = scheme == "https";
    let (hostport, path) = rest
        .split_once('/')
        .map(|(host, path)| (host, format!("/{path}")))
        .unwrap_or((rest, "/".into()));
    let (host, port) = match hostport.rsplit_once(':') {
        Some((host, port)) if !host.is_empty() && port.chars().all(|ch| ch.is_ascii_digit()) => {
            (
                host.to_string(),
                port.parse::<u16>().map_err(|error| error.to_string())?,
            )
        }
        _ => (hostport.to_string(), if https { 443 } else { 80 }),
    };
    Ok((https, host, port, path))
}

#[cfg(windows)]
fn utf16(value: &str) -> Vec<u16> {
    value.encode_utf16().chain(std::iter::once(0)).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn newer_release_detected() {
        assert!(is_newer("0.1.1", "0.1.0"));
        assert!(is_newer("v0.2.0", "0.1.9"));
        assert!(!is_newer("0.1.0", "0.1.0"));
        assert!(!is_newer("0.1.0", "0.1.1"));
        assert!(is_newer("1.0.0", "1.0.0-beta.1"));
        assert!(!is_newer("1.0.0-beta.1", "1.0.0"));
    }

    #[test]
    fn windows_asset_prefers_setup_exe() {
        let assets = vec![
            GhAsset {
                name: "FloatShot_0.1.1_x64_en-US.msi".into(),
                browser_download_url: "https://example.com/a.msi".into(),
            },
            GhAsset {
                name: "FloatShot_0.1.1_x64-setup.exe".into(),
                browser_download_url: "https://example.com/a.exe".into(),
            },
        ];
        let picked = pick_asset(&assets).expect("asset");
        assert!(picked.name.ends_with("-setup.exe"));
    }
}
