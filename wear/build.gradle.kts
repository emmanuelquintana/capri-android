// (1.18, layer 2: «Capri en tu reloj») the Wear OS app. Plain Views, no Compose; the same plugins as :app (root build.gradle.kts).
plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "io.github.emmanuelquintana.capri.wear"
    compileSdk = 36

    defaultConfig {
        // the phone's package, on purpose: the Data Layer matches the two apps by it
        applicationId = "io.github.emmanuelquintana.capri"
        minSdk = 30
        targetSdk = 34
        // the same numbering as :app (versionName and versionCode of the phone app)
        versionCode = 11701
        versionName = "1.17.1"
    }

    // debug only for now: no release signing, no shrinking (a Play release comes later, in the phone's listing)
    buildTypes {
        release {
            isMinifyEnabled = false
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
}

dependencies {
    implementation("com.google.android.gms:play-services-wearable:18.2.0")
    implementation("androidx.core:core-ktx:1.13.1")
    implementation("androidx.wear:wear:1.3.0")
}
