package app.bosun.launcher

import android.app.Activity
import android.content.Intent
import android.os.Bundle

/**
 * Takes the one-time sign-in code from connect-phone.mjs on the Mac. The
 * manifest only lets adb start this, so other apps can't feed Bosun a code.
 */
class ConnectActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        connectCode = intent.getStringExtra("code")
        startActivity(
            Intent(this, HomeActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        )
        finish()
    }
}
