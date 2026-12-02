# ACADLYX Student Mobile

Native Android and iOS application for ACADLYX students. Faculty, parent, staff, and administrator workspaces remain in the existing web application.

## Architecture

- Expo SDK 58 and React Native with TypeScript.
- Existing ACADLYX API and production database are reused.
- Access and refresh tokens are stored using Expo SecureStore.
- Student sign-in is checked against the authenticated user endpoint; non-student roles are rejected.
- Student data comes from the existing student dashboard, timetable, and student portal endpoints.
- There is no separate mobile database and no duplicated business logic.

## Local setup

1. Change into the mobile directory.
2. Copy .env.example to .env.
3. Run npm install.
4. Run npx expo install --fix.
5. Run npm run start.

EXPO_PUBLIC_API_URL should be the API origin only, without /api/v1. The default is https://acadlyx-api.onrender.com.

## Type checking

Run npm run typecheck.

## Android APK and iOS builds

1. Run npx eas-cli login.
2. Run npx eas-cli init to link this project to the ACADLYX Expo account.
3. Run npx eas-cli build --platform android --profile preview for an installable APK.
4. Run npx eas-cli build --platform ios --profile preview for an iOS build.

The first EAS initialization adds the generated project ID to the Expo configuration. Production builds use the production profile and are intended for store submission.

## API and access boundaries

- The mobile UI only exposes student workspace screens.
- Successful authentication is not sufficient: the authenticated user must have the STUDENT role.
- Protected data is requested using the student's own authenticated identity. The app does not accept a student ID from the device to fetch another student's records.
- The backend remains authoritative for role permissions, tenant isolation, feature entitlements, and session validity.
- Non-student accounts should continue using the existing ACADLYX web app.

## First-run notes

Before building, set EXPO_PUBLIC_API_URL to the correct production or test API origin. Run npx expo install --fix and npx expo-doctor after dependency installation to align native package versions with the installed Expo SDK. EAS project linking and signing credentials are account operations and are not committed to this repository.