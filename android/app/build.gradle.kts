plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.memory.yearbook"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.memory.yearbook"
        minSdk = 24
        targetSdk = 35
        versionCode = 2
        versionName = "1.0.1"

        // 预置网址：留空 = 第一次打开让用户自己填。
        // 想直接进站就填成 "https://你的域名/memory/index.php"
        buildConfigField("String", "DEFAULT_URL", "\"http://ser270472228666.ahostxg.idc001.site/memory/\"")
    }

    buildFeatures {
        buildConfig = true
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }

    buildTypes {
        getByName("release") {
            isMinifyEnabled = false
            // 没配签名时产出的是 unsigned apk，装之前要先签一下；
            // CI 里默认出 debug 包，直接能装。
        }
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.13.1")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("androidx.swiperefreshlayout:swiperefreshlayout:1.1.0")
}
