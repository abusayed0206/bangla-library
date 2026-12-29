#!/bin/sh
# Creates the Android project in src-tauri/gen/android. It holds nothing hand-written, so it is not committed.
set -e
npm run tauri -- android init --ci
npm run tauri -- icon src-tauri/icons/app-icon.json
# F-Droid rejects the dependency list that Gradle encrypts for Google.
cat >> src-tauri/gen/android/app/build.gradle.kts <<'E'

android {
    dependenciesInfo {
        includeInApk = false
    }
}
E
# Our own main window. Back goes straight to the page: through Tauri's listener it sometimes closed the Hadith app.
# The page also says whether it is dark, so that the clock and the other icons of Android stay readable.
activity=$(find src-tauri/gen/android/app/src/main/java -name MainActivity.kt)
cat > "$activity" <<'E'
package app.sayed.banglalibrary

import android.annotation.SuppressLint
import android.os.Bundle
import android.view.View
import android.webkit.JavascriptInterface
import android.webkit.WebView
import androidx.activity.enableEdgeToEdge
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import kotlin.math.ceil

class MainActivity : TauriActivity() {
  private var page: WebView? = null
  @Volatile private var top = 0
  @Volatile private var bottom = 0

  override fun onCreate(savedInstanceState: Bundle?) {
    enableEdgeToEdge()
    super.onCreate(savedInstanceState)
  }

  override fun onWebViewCreate(webView: WebView) {
    page = webView
    webView.addOnLayoutChangeListener { view, _, _, _, _, _, _, _, _ -> measureBars(view) }
    webView.addJavascriptInterface(SystemBars(), "SystemBars")
  }

  private fun measureBars(view: View) {
    val insets = ViewCompat.getRootWindowInsets(view) ?: return
    // Also while the status bar is hidden, so that the text does not jump and stays clear of the camera
    val bars = insets.getInsetsIgnoringVisibility(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
    val density = resources.displayMetrics.density
    top = ceil(bars.top / density).toInt()
    bottom = ceil(bars.bottom / density).toInt()
  }

  inner class SystemBars {
    // The WebView tells only the first page how high the bars are. These are in CSS pixels, for all others.
    @JavascriptInterface fun top(): Int = this@MainActivity.top

    @JavascriptInterface fun bottom(): Int = this@MainActivity.bottom

    @JavascriptInterface
    fun dark(on: Boolean) {
      runOnUiThread {
        val bars = WindowCompat.getInsetsController(window, window.decorView)
        bars.isAppearanceLightStatusBars = !on
        bars.isAppearanceLightNavigationBars = !on
      }
    }

    @JavascriptInterface
    fun reading(on: Boolean) {
      runOnUiThread {
        val bars = WindowCompat.getInsetsController(window, window.decorView)
        bars.systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        val status = WindowInsetsCompat.Type.statusBars()
        if (on) bars.hide(status) else bars.show(status)
      }
    }
  }

  @SuppressLint("MissingSuperCall")
  @Deprecated("Android 16 has a newer way, which the manifest turns off so that all versions behave the same")
  override fun onBackPressed() {
    val view = page
    if (view == null) {
      moveTaskToBack(true)
      return
    }
    view.evaluateJavascript("window.goBack ? window.goBack() : false") { wentBack ->
      if (wentBack != "true") moveTaskToBack(true)
    }
  }
}
E
# The app's colours from the first moment, instead of a white or black screen
themes=$(find src-tauri/gen/android/app/src/main/res -name 'themes.xml')
[ -n "$themes" ]
for file in $themes; do
  case $file in *night*) colour='#101714' ;; *) colour='#dfe7e1' ;; esac
  sed -i.bak 's|</style>|  <item name="android:windowBackground">'$colour'</item>\
    </style>|' "$file"
  grep -q 'windowBackground' "$file"
done
find src-tauri/gen/android/app/src/main/res -name '*.bak' -delete
# AppCompat asks Google Play services for an emoji font at every start. The app has its own fonts,
# and Android would close it whenever Play services restart.
manifest=src-tauri/gen/android/app/src/main/AndroidManifest.xml
grep -q 'xmlns:tools' $manifest || sed -i.bak 's|<manifest |<manifest xmlns:tools="http://schemas.android.com/tools" |' $manifest
sed -i.bak 's|</application>|  <provider android:name="androidx.startup.InitializationProvider"\
            android:authorities="${applicationId}.androidx-startup" android:exported="false" tools:node="merge">\
            <meta-data android:name="androidx.emoji2.text.EmojiCompatInitializer" tools:node="remove" />\
        </provider>\
    </application>|' $manifest
rm -f $manifest.bak
grep -q 'EmojiCompatInitializer' $manifest
# Books and the catalog come from the internet
grep -q 'android.permission.INTERNET' $manifest
sed -i.bak 's|<application|<application android:enableOnBackInvokedCallback="false"|' $manifest
rm -f $manifest.bak
grep -q 'enableOnBackInvokedCallback="false"' $manifest
