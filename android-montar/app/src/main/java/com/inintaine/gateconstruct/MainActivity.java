package com.inintaine.gateconstruct.montar;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.content.ActivityNotFoundException;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;

import java.io.ByteArrayInputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.HashMap;
import java.util.Map;

public final class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final String HOME = "https://" + HOST + "/assets/index.html";
    private static final int OPEN_JSON = 41;
    private static final int SAVE_JSON = 42;
    private static final int MAX_JSON_CHARS = 32 * 1024 * 1024;
    private WebView web;
    private ValueCallback<Uri[]> pendingImport;
    private String pendingExport;
    private boolean started;
    private boolean backInProgress;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.rgb(11, 15, 20));
        web = new WebView(this);
        web.setBackgroundColor(Color.rgb(11, 15, 20));
        root.addView(web, new FrameLayout.LayoutParams(-1, -1));
        setContentView(root);
        // Keep the content clear of camera cutouts and any temporarily visible system bars.
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            root.setOnApplyWindowInsetsListener((view, insets) -> {
                android.graphics.Insets safe = insets.getInsets(
                    WindowInsets.Type.displayCutout() | WindowInsets.Type.systemBars() | WindowInsets.Type.ime());
                view.setPadding(safe.left, safe.top, safe.right, safe.bottom);
                return insets;
            });
            root.requestApplyInsets();
        }
        enterImmersiveMode();
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(true); // only needed by the system document chooser
        settings.setAllowFileAccessFromFileURLs(false);
        settings.setAllowUniversalAccessFromFileURLs(false);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setSupportMultipleWindows(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setMediaPlaybackRequiresUserGesture(true);
        settings.setTextZoom(100);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        if (Build.VERSION.SDK_INT >= 29) settings.setForceDark(WebSettings.FORCE_DARK_OFF);
        WebView.setWebContentsDebuggingEnabled(false);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.addJavascriptInterface(new LocalBridge(), "GateConstructAndroid");
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView w, WebResourceRequest request) {
                return !request.isForMainFrame() || !allowedPage(request.getUrl());
            }

            @Override public WebResourceResponse shouldInterceptRequest(WebView w, WebResourceRequest request) {
                Uri uri = request.getUrl();
                String path = uri.getPath();
                if ("https".equals(uri.getScheme()) && HOST.equals(uri.getHost()) &&
                    uri.getPort() == -1 && "GET".equals(request.getMethod()) && path != null) {
                    String file = null, type = null;
                    if (path.equals("/assets/index.html")) { file = "index.html"; type = "text/html"; }
                    if (path.equals("/assets/i18n.js")) { file = "i18n.js"; type = "application/javascript"; }
                    if (path.equals("/assets/android.js")) { file = "android.js"; type = "application/javascript"; }
                    if (path.equals("/assets/android.css")) { file = "android.css"; type = "text/css"; }
                    if (path.equals("/assets/montar.js")) { file = "montar.js"; type = "application/javascript"; }
                    if (path.equals("/assets/montar.css")) { file = "montar.css"; type = "text/css"; }
                    if (path.equals("/assets/images/montar-circuit-texture.png")) { file = "images/montar-circuit-texture.png"; type = "image/png"; }
                    if (path.equals("/assets/images/montar-no-wings.png")) { file = "images/montar-no-wings.png"; type = "image/png"; }
                    if (path.equals("/assets/images/montar-wings.png")) { file = "images/montar-wings.png"; type = "image/png"; }
                    if (path.equals("/assets/article-schemes.json")) { file = "article-schemes.json"; type = "application/json"; }
                    if (file != null) {
                        try {
                            InputStream input = getAssets().open(file);
                            Map<String,String> headers = new HashMap<>();
                            headers.put("Cache-Control", "no-store");
                            headers.put("X-Content-Type-Options", "nosniff");
                            headers.put("Content-Security-Policy", "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; frame-src 'none'; base-uri 'none'");
                            return new WebResourceResponse(type, "UTF-8", 200, "OK", headers, input);
                        } catch (Exception ignored) { }
                    }
                }
                // Files chosen by the system picker are accessible to the file input.
                if ("content".equals(uri.getScheme()) && pendingImport == null && !request.isForMainFrame()) {
                    return null;
                }
                return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found",
                    Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
            }

            @Override public void onPageFinished(WebView w, String url) {
                if (allowedPage(Uri.parse(url))) {
                    started = true;
                    if (!getPreferences(MODE_PRIVATE).getBoolean("started", false)) {
                        getPreferences(MODE_PRIVATE).edit().putBoolean("started", true).apply();
                    }
                }
            }

            @Override public boolean onRenderProcessGone(WebView view, android.webkit.RenderProcessGoneDetail detail) {
                // Android may reclaim a renderer under memory pressure. Restart the activity.
                FrameLayout parent = (FrameLayout) view.getParent();
                if (parent != null) parent.removeView(view);
                view.destroy();
                web = null;
                recreate();
                return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView w, ValueCallback<Uri[]> callback,
                                                        FileChooserParams params) {
                if (pendingImport != null) pendingImport.onReceiveValue(null);
                pendingImport = callback;
                Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                // Some Android file providers label JSON as text/plain or binary.
                intent.setType("*/*");
                intent.putExtra(Intent.EXTRA_MIME_TYPES,
                    new String[]{"application/json", "text/plain", "application/octet-stream"});
                try {
                    startActivityForResult(intent, OPEN_JSON);
                } catch (ActivityNotFoundException e) {
                    pendingImport = null;
                    callback.onReceiveValue(null);
                    message("Не найдено приложение для открытия файлов");
                }
                return true;
            }
        });
        // The game defaults to Russian on the first launch, then remembers the chosen language.
        boolean first = !getPreferences(MODE_PRIVATE).getBoolean("started", false);
        web.loadUrl(HOME + (first ? "?lang=ru" : ""));
    }

    private boolean allowedPage(Uri uri) {
        return uri != null && "https".equals(uri.getScheme()) &&
            HOST.equals(uri.getHost()) && uri.getPort() == -1 && "/assets/index.html".equals(uri.getPath());
    }

    private void enterImmersiveMode() {
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController c = getWindow().getInsetsController();
            if (c != null) {
                c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                c.hide(WindowInsets.Type.systemBars());
            }
        } else {
            getWindow().getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN |
                View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE |
                View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        }
    }

    @Override public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) enterImmersiveMode();
    }

    private void message(String text) {
        Toast.makeText(this, text, Toast.LENGTH_SHORT).show();
    }

    private final class LocalBridge {
        @JavascriptInterface public void exportJson(String json) {
            if (json == null || json.length() > MAX_JSON_CHARS) {
                runOnUiThread(() -> message("Схема слишком большая для экспорта"));
                return;
            }
            runOnUiThread(() -> {
                if (pendingExport != null) return;
                pendingExport = json;
                Intent create = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                create.addCategory(Intent.CATEGORY_OPENABLE);
                create.setType("application/json");
                create.putExtra(Intent.EXTRA_TITLE, "logic-circuit.json");
                try {
                    startActivityForResult(create, SAVE_JSON);
                } catch (ActivityNotFoundException e) {
                    pendingExport = null;
                    message("Не найдено приложение для сохранения файлов");
                }
            });
        }

        @JavascriptInterface public void copyText(String text) {
            if (text == null || text.length() > 2 * 1024 * 1024) return;
            runOnUiThread(() -> {
                ClipboardManager clipboard = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
                if (clipboard != null) clipboard.setPrimaryClip(ClipData.newPlainText("Gate Construct JSON", text));
            });
        }
    }

    @Override protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == OPEN_JSON) {
            ValueCallback<Uri[]> cb = pendingImport;
            pendingImport = null;
            if (cb != null) {
                Uri uri = resultCode == RESULT_OK && data != null ? data.getData() : null;
                cb.onReceiveValue(uri == null ? null : new Uri[]{uri});
            }
        } else if (requestCode == SAVE_JSON) {
            String json = pendingExport;
            pendingExport = null;
            Uri uri = resultCode == RESULT_OK && data != null ? data.getData() : null;
            if (uri != null && json != null) {
                // Large exports should not block the UI thread.
                new Thread(() -> {
                    boolean ok = false;
                    try (OutputStream out = getContentResolver().openOutputStream(uri, "wt")) {
                        if (out != null) {
                            out.write(json.getBytes(StandardCharsets.UTF_8));
                            ok = true;
                        }
                    } catch (Exception ignored) { }
                    boolean succeeded = ok;
                    runOnUiThread(() -> message(succeeded ? "Схема сохранена" : "Не удалось сохранить схему"));
                }, "circuit-export").start();
            }
        }
        enterImmersiveMode();
    }

    @Override public void onBackPressed() {
        if (web == null || !started) { super.onBackPressed(); return; }
        if (backInProgress) return;
        backInProgress = true;
        web.evaluateJavascript("typeof gateConstructBack === 'function' && gateConstructBack()", result -> {
            backInProgress = false;
            if (!"true".equals(result)) {
                new AlertDialog.Builder(this).setTitle("Gate Construct")
                    .setMessage("Выйти из игры?")
                    .setNegativeButton("Отмена", null)
                    .setPositiveButton("Выйти", (dialog, which) -> finish()).show();
            }
        });
    }

    @Override protected void onPause() {
        if (web != null) {
            if (started) web.evaluateJavascript("typeof gateConstructSuspend === 'function' && gateConstructSuspend()", null);
            web.onPause();
        }
        super.onPause();
    }

    @Override protected void onResume() {
        super.onResume();
        if (web != null) web.onResume();
        enterImmersiveMode();
    }

    @Override protected void onDestroy() {
        if (pendingImport != null) pendingImport.onReceiveValue(null);
        pendingImport = null;
        if (web != null) {
            web.removeJavascriptInterface("GateConstructAndroid");
            FrameLayout parent = (FrameLayout) web.getParent();
            if (parent != null) parent.removeView(web);
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }
}
