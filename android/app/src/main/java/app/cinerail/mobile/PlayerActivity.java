package app.cinerail.mobile;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.os.Message;
import android.view.View;
import android.webkit.CookieManager;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;
import java.util.Collections;

import java.io.ByteArrayInputStream;
import java.lang.reflect.Method;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.HashMap;
import java.util.Map;

public class PlayerActivity extends Activity {
    private static final String AGENT =
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.6778.200 Safari/537.36";
    private static final String PATCH =
        "(function(){try{var p=HTMLFormElement.prototype;if(p.submit&&!p.submit.__c){var s=p.submit;"
            + "var w=function(){var n=this.querySelectorAll('input[name=\"cf_client_mobile\"]');"
            + "for(var i=0;i<n.length;i++)n[i].value='';return s.apply(this,arguments)};"
            + "w.__c=1;p.submit=w}}catch(e){}})();";

    private WebView webView;
    private String pageUrl = "";
    private String fallbackUrl = "";
    private volatile String embedHost = "";
    private boolean pendingOffline = false;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        pageUrl = getIntent().getStringExtra("url");
        fallbackUrl = getIntent().getStringExtra("fallback");
        if (!isPlayable(pageUrl)) {
            finish();
            return;
        }
        if (!isPlayable(fallbackUrl)) fallbackUrl = "";
        embedHost = hostOf(pageUrl);

        setContentView(R.layout.activity_player);
        webView = findViewById(R.id.player_view);
        webView.setBackgroundColor(Color.parseColor("#0c0b09"));
        findViewById(R.id.player_back).setOnClickListener(view -> finish());
        View original = findViewById(R.id.player_original);
        if (!fallbackUrl.isEmpty()) {
            original.setVisibility(View.VISIBLE);
            original.setOnClickListener(view -> loadFallback());
        }

        CookieManager cookies = CookieManager.getInstance();
        cookies.setAcceptCookie(true);
        cookies.setAcceptThirdPartyCookies(webView, true);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setSupportMultipleWindows(true);
        settings.setJavaScriptCanOpenWindowsAutomatically(true);
        settings.setLoadWithOverviewMode(true);
        settings.setUseWideViewPort(true);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        settings.setUserAgentString(AGENT);

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onCreateWindow(WebView view, boolean isDialog, boolean isUserGesture, Message resultMsg) {
                WebView probe = new WebView(view.getContext());
                probe.getSettings().setJavaScriptEnabled(true);
                probe.getSettings().setUserAgentString(AGENT);
                probe.setWebViewClient(new WebViewClient() {
                    @Override
                    public boolean shouldOverrideUrlLoading(WebView popup, WebResourceRequest request) {
                        Uri target = request == null ? null : request.getUrl();
                        String url = target == null ? "" : target.toString();
                        if (isPlayable(url)) view.loadUrl(url);
                        popup.destroy();
                        return true;
                    }
                });
                WebView.WebViewTransport transport = (WebView.WebViewTransport) resultMsg.obj;
                transport.setWebView(probe);
                resultMsg.sendToTarget();
                return true;
            }
        });
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                if (request == null || request.getUrl() == null) return true;
                Uri target = request.getUrl();
                String scheme = target.getScheme() == null ? "" : target.getScheme();
                boolean http = "http".equalsIgnoreCase(scheme) || "https".equalsIgnoreCase(scheme);
                if (!request.isForMainFrame()) return !http;
                if (!http) return true;
                return false;
            }

            @Override
            public void onPageStarted(WebView view, String url, Bitmap favicon) {
                installPatch(view);
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                if (pendingOffline && url != null && url.startsWith("about:blank")) {
                    pendingOffline = false;
                    view.loadDataWithBaseURL("https://cinerail.local/", offlineHtml(), "text/html", "UTF-8", null);
                    return;
                }
                installPatch(view);
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request == null || !request.isForMainFrame()) return;
                final boolean foreign = request.getUrl() != null && isForeignHost(request.getUrl().getHost());
                view.post(() -> {
                    if (webView == null) return;
                    if (foreign) {
                        String now = webView.getUrl();
                        String host = hostOf(now);
                        if (now != null && host != null && !isForeignHost(host) && !"about:blank".equals(now)) return;
                    }
                    showOffline();
                });
            }
        });
        installDocumentStart(webView);
        webView.loadUrl(pageUrl);
    }

    private void installDocumentStart(WebView view) {
        PlayerAssist.install(view);
        if (WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) {
            WebViewCompat.addDocumentStartJavaScript(view, PATCH, Collections.singleton("*"));
        }
    }

    private void installPatch(WebView view) {
        if (view == null) return;
        view.evaluateJavascript(PATCH + PlayerAssist.JS, null);
    }

    private void loadFallback() {
        if (!isPlayable(fallbackUrl) || webView == null) return;
        pendingOffline = false;
        embedHost = hostOf(fallbackUrl);
        webView.loadUrl(fallbackUrl);
    }

    private void showOffline() {
        if (webView == null || pendingOffline) return;
        pendingOffline = true;
        webView.stopLoading();
        webView.loadUrl("about:blank");
    }

    private String offlineHtml() {
        String next = isPlayable(fallbackUrl)
            ? "Toca em Áudio original para assistir."
            : "Volta e tenta de novo.";
        return "<!DOCTYPE html><html><head><meta charset='utf-8'></head>"
            + "<body style='margin:0;height:100vh;display:grid;place-items:center;background:#0c0b09;color:#f4efe6;font-family:sans-serif;text-align:center;padding:24px'>"
            + "<p>O servidor do filme recusou a conexão.<br>" + next + "</p></body></html>";
    }

    private boolean isForeignHost(String host) {
        if (host == null || embedHost == null || embedHost.isEmpty()) return false;
        if ("cinerail.local".equalsIgnoreCase(host)) return false;
        return !embedHost.equalsIgnoreCase(host);
    }

    private String hostOf(String url) {
        if (url == null) return null;
        try {
            return Uri.parse(url).getHost();
        } catch (Exception ignored) {
            return null;
        }
    }

    private boolean isPlayable(String url) {
        if (url == null || url.length() > 2000) return false;
        try {
            Uri uri = Uri.parse(url);
            return "https".equalsIgnoreCase(uri.getScheme()) && uri.getHost() != null;
        } catch (Exception ignored) {
            return false;
        }
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
            return;
        }
        super.onBackPressed();
    }

    @Override
    protected void onDestroy() {
        if (webView != null) {
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }
}
