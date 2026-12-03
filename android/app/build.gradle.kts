import org.gradle.api.tasks.Sync

plugins { id("com.android.application") }

val generatedKaloriWebAssets = layout.buildDirectory.dir("generated/kaloriWebAssets")
val syncKaloriWebAssets by tasks.registering(Sync::class) {
    val webRoot = rootProject.projectDir.parentFile
    from(webRoot) {
        include(
            "index.html", "foods.html", "meal-builder.html", "profile.html",
            "barcode.html", "history.html", "tracking.html", "blood-pressure.html", "period-tracker.html", "health-records.js", "health-ui.js", "food-search.js", "food-discovery.js", "food-catalog.js",
            "packaged-foods.js", "usda-foods.js", "usda-nutrients.json", "food-nutrition-ui.js", "food-quality.js", "journal-data.js", "full-backup.js", "kalori-ui.css", "kalori-nav.js", "apple-touch-icon.png", "icon-192.png", "icon-512.png", "manifest.webmanifest", "service-worker.js"
        )
    }
    into(generatedKaloriWebAssets)
}

android {
    namespace = "com.kalori.journal"
    compileSdk = 35
    defaultConfig {
        applicationId = "com.kalori.journal"
        minSdk = 26
        targetSdk = 35
        versionCode = 6
        versionName = "1.0.0"
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    sourceSets.getByName("main").assets.srcDir(generatedKaloriWebAssets)
}

dependencies {
    implementation("androidx.webkit:webkit:1.12.1")
}

// The generated source directory by itself does not reliably schedule the Sync task.
// Merge tasks must wait until the offline HTML/JS assets have actually been copied.
tasks.matching { it.name.startsWith("merge") && it.name.endsWith("Assets") }.configureEach {
    dependsOn(syncKaloriWebAssets)
}

// Release lint also reads the generated web assets. Declare both consumers
// explicitly so Gradle 8.9 validates the task graph before packaging.
tasks.matching {
    it.name == "lintVitalAnalyzeRelease" ||
        it.name == "generateReleaseLintVitalReportModel"
}.configureEach {
    dependsOn(syncKaloriWebAssets)
}
