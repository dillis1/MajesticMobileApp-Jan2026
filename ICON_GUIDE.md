# App Icon Generation Guide

This project uses a custom icon generation system to automatically create app icons for both iOS and Android platforms from a single source image.

## Quick Start

1. **Place your icon**: Put your icon file at `./assets/icon.png`
   - Recommended size: 1024x1024 pixels
   - Format: PNG with transparency if needed
   - Should be square

2. **Generate icons**: Run one of these commands:
   ```bash
   # Generate for both platforms
   npm run generate-icons
   
   # Generate for iOS only
   npm run generate-icons-ios
   
   # Generate for Android only
   npm run generate-icons-android
   ```

## Icon Requirements

### Source Image
- **Size**: 1024x1024 pixels (minimum)
- **Format**: PNG (recommended)
- **Background**: Transparent or solid color
- **Design**: Simple, recognizable design that works at small sizes

### Generated Sizes

#### iOS Icons
The system generates these iOS icon sizes:
- 40x40, 60x60 (20pt @2x, @3x)
- 58x58, 87x87 (29pt @2x, @3x)
- 80x80, 120x120 (40pt @2x, @3x)
- 120x120, 180x180 (60pt @2x, @3x)
- 1024x1024 (App Store)

#### Android Icons
The system generates these Android icon sizes:
- 48x48 (mdpi)
- 72x72 (hdpi)
- 96x96 (xhdpi)
- 144x144 (xxhdpi)
- 192x192 (xxxhdpi)

## File Structure

```
majestic/
├── assets/
│   └── icon.png              # Your source icon (1024x1024)
├── scripts/
│   └── generate-icons.js     # Custom icon generation script
├── ios/majestic/Images.xcassets/
│   └── AppIcon.appiconset/   # Generated iOS icons
└── android/app/src/main/res/
    ├── mipmap-mdpi/          # 48x48 icons
    ├── mipmap-hdpi/          # 72x72 icons
    ├── mipmap-xhdpi/         # 96x96 icons
    ├── mipmap-xxhdpi/        # 144x144 icons
    └── mipmap-xxxhdpi/       # 192x192 icons
```

## Available Scripts

| Script | Description |
|--------|-------------|
| `npm run generate-icons` | Generate icons for both iOS and Android |
| `npm run generate-icons-ios` | Generate icons for iOS only |
| `npm run generate-icons-android` | Generate icons for Android only |

## Troubleshooting

### Icon Not Found
If you see "Icon not found" error:
1. Make sure `icon.png` exists in the `./assets/` folder
2. Check the file path is correct
3. Verify the file is a valid PNG image

### Icon Quality Issues
- Use a high-resolution source image (1024x1024 or larger)
- Ensure your design is simple and recognizable at small sizes
- Test how your icon looks at 20x20 pixels (smallest iOS size)

### Platform-Specific Issues
- **iOS**: Icons are automatically added to the Xcode project
- **Android**: Icons replace existing launcher icons
- After generating icons, clean and rebuild your app

## Manual Override

If you need to manually customize icons:
1. Generate icons using the automated system
2. Manually replace specific sizes in the generated folders
3. Update the `Contents.json` file for iOS if you change the structure

## Best Practices

1. **Design**: Keep your icon simple and recognizable
2. **Testing**: Test your icon at different sizes
3. **Consistency**: Use the same design across all platforms
4. **Updates**: Regenerate icons whenever you update your app icon design
5. **Version Control**: Commit your source icon to version control

## Notes

- The icon generation system uses `react-native-make` under the hood
- Generated icons automatically replace existing launcher icons
- No manual configuration needed - just place your source icon and run the script
- The system handles both regular and rounded Android launcher icons
