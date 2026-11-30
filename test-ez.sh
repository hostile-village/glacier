pnpm run build
npx cap sync android
cd android
./gradlew assembleDebug
cd ..
cp android/app/build/outputs/apk/debug/app-debug.apk releases/app-debug.apk
git status
