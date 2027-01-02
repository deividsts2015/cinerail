package app.cinerail.mobile;

import android.webkit.WebView;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;
import java.util.Collections;

/** Opens the first working server without waiting for a tap. */
public final class PlayerAssist {
    static final String JS =
        "(function(){if(window.__railPick)return;window.__railPick=1;"
            + "function text(el){return ((el.innerText||el.textContent||'')+'').replace(/\\s+/g,' ').trim().toLowerCase();}"
            + "function abs(h){try{return new URL(h,location.href).href;}catch(e){return '';}}"
            + "function hrefOf(el){var n=el;for(var i=0;i<6&&n;i++,n=n.parentElement){"
            + "var h=n.href|| (n.getAttribute&&(n.getAttribute('href')||n.getAttribute('data-url')||n.getAttribute('data-href')||n.getAttribute('data-link')||n.getAttribute('data-src')))||'';"
            + "h=abs(h);if(/^https?:/i.test(h))return h;"
            + "var oc=(n.getAttribute&&n.getAttribute('onclick'))||'';"
            + "var m=oc.match(/https?:\\/\\/[^'\"\\s)]+/);if(m)return m[0];}return '';}"
            + "function go(url){if(!url||window.__railGone)return;window.__railGone=1;location.href=url;}"
            + "function pick(){if(document.querySelector('video'))return true;"
            + "var nodes=document.querySelectorAll('a,button,div,li,span');var best=null;"
            + "for(var i=0;i<nodes.length;i++){var t=text(nodes[i]);"
            + "if(t==='servidor principal'||t==='servidor 1'||t==='servidor'){best=nodes[i];break;}}"
            + "if(!best)return false;var url=hrefOf(best);if(url){go(url);return true;}"
            + "try{best.click();}catch(e){}return false;}"
            + "var n=0;var timer=setInterval(function(){n++;if(pick()||n>50)clearInterval(timer);},300);"
            + "try{new MutationObserver(function(){pick();}).observe(document.documentElement,{childList:true,subtree:true});}catch(e){}"
            + "})();";

    private PlayerAssist() {}

    public static void install(WebView view) {
        if (view == null) return;
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) return;
        WebViewCompat.addDocumentStartJavaScript(view, JS, Collections.singleton("*"));
    }
}
