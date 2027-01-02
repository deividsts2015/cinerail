package app.cinerail.mobile;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.net.Uri;
import android.os.Bundle;
import android.os.Message;
import android.view.View;
import android.webkit.CookieManager;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

/**
 * After the captcha, a phone user-agent makes the player leave for a host that
 * refuses the connection. A desktop agent keeps the movie on the same page.
 * If that host still fails, the screen stays in the app and offers the other audio.
 */
public class PlayerActivity extends Activity {
    private static final String AGENT =
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.6778.200 Safari/537.36";

    private WebView webView;
    private String pageUrl = "";
    private String fallbackUrl = "";
    private boolean triedFallback = false;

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

        setContentView(R.layout.activity_player);
        webView = findViewById(R.id.player_view);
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
                probe.getSettings().setUserAgentString(AGENT);
                probe.setWebViewClient(new WebViewClient() {
                    @Override
                    public boolean shouldOverrideUrlLoading(WebView popup, WebResourceRequest request) {
                        String target = request.getUrl().toString();
                        if (isPlayable(target)) view.loadUrl(target);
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
                Uri target = request.getUrl();
                String scheme = target == null ? "" : target.getScheme();
                return !"http".equalsIgnoreCase(scheme) && !"https".equalsIgnoreCase(scheme);
            }

            @Override
            public void onPageStarted(WebView view, String url, android.graphics.Bitmap favicon) {
                view.evaluateJavascript(
                    "(function(){try{var s=HTMLFormElement.prototype.submit;"
                        + "HTMLFormElement.prototype.submit=function(){"
                        + "var n=this.querySelectorAll('input[name=\"cf_client_mobile\"]');"
                        + "for(var i=0;i<n.length;i++) n[i].value='';"
                        + "return s.apply(this, arguments);};}catch(e){}})();",
                    null);
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (!request.isForMainFrame()) return;
                view.post(() -> recover(request.getUrl().toString()));
            }
        });
        webView.loadUrl(pageUrl);
    }

    private void loadFallback() {
        if (!isPlayable(fallbackUrl) || webView == null) return;
        triedFallback = true;
        webView.loadUrl(fallbackUrl);
    }

    private void recover(String failedUrl) {
        if (webView == null) return;
        if (!triedFallback && isPlayable(fallbackUrl) && failedUrl != null && !failedUrl.startsWith(fallbackUrl)) {
            Toast.makeText(this, "Esse servidor recusou. Abrindo o áudio original.", Toast.LENGTH_LONG).show();
            loadFallback();
            return;
        }
        String html = "<!DOCTYPE html><html><body style='margin:0;height:100vh;display:grid;place-items:center;background:#0c0b09;color:#f4efe6;font-family:sans-serif;text-align:center;padding:24px'>"
            + "<p>O servidor do filme recusou a conexão.<br>Volta e tenta de novo, ou toca em Áudio original.</p></body></html>";
        webView.loadDataWithBaseURL("https://cinerail.local/", html, "text/html", "UTF-8", null);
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
