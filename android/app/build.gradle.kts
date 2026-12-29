plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// Override with -PbosunUrl=http://10.0.2.2:3000 to test a local server (debug only).
val bosunUrl = (findProperty("bosunUrl") as String?)
    ?: "https://bosun-horservex-holdings.vercel.app"

android {
    namespace = "app.bosun.launcher"
    compileSdk = 35

    defaultConfig {
        applicationId = "app.bosun.launcher"
        minSdk = 29
        targetSdk = 34
        versionCode = 1
        versionName = "1.0"
        buildConfigField("String", "BOSUN_URL", "\"$bosunUrl\"")
    }
    buildFeatures { buildConfig = true }
    buildTypes {
        release {
            // Personal sideloading only: signed with this Mac's debug key. Updates
            // must be built on the same Mac. Use a real key before any store release.
            signingConfig = signingConfigs.getByName("debug")
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
}

dependencies {
    implementation("androidx.core:core:1.13.1")
    implementation("androidx.webkit:webkit:1.12.1")
}
