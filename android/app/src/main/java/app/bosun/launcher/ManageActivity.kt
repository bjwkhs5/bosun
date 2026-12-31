package app.bosun.launcher

import android.app.Activity
import android.content.Intent
import android.os.Bundle

/**
 * Shows the lockdown controls, which the locked phone itself doesn't offer.
 * Like ConnectActivity, the manifest only lets the Mac start this, over adb.
 */
class ManageActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        manageRequested = true
        startActivity(
            Intent(this, HomeActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        )
        finish()
    }
}
