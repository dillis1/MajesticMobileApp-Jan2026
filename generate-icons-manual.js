const { createCanvas } = require('canvas');
const fs = require('fs');
const path = require('path');

// Icon sizes for different platforms
const iosSizes = [
  { name: 'icon-20@2x.png', size: 40 },
  { name: 'icon-20@3x.png', size: 60 },
  { name: 'icon-29@2x.png', size: 58 },
  { name: 'icon-29@3x.png', size: 87 },
  { name: 'icon-40@2x.png', size: 80 },
  { name: 'icon-40@3x.png', size: 120 },
  { name: 'icon-60@2x.png', size: 120 },
  { name: 'icon-60@3x.png', size: 180 },
  { name: 'icon-1024.png', size: 1024 }
];

const androidSizes = [
  { folder: 'mipmap-mdpi', name: 'ic_launcher.png', size: 48 },
  { folder: 'mipmap-mdpi', name: 'ic_launcher_round.png', size: 48 },
  { folder: 'mipmap-hdpi', name: 'ic_launcher.png', size: 72 },
  { folder: 'mipmap-hdpi', name: 'ic_launcher_round.png', size: 72 },
  { folder: 'mipmap-xhdpi', name: 'ic_launcher.png', size: 96 },
  { folder: 'mipmap-xhdpi', name: 'ic_launcher_round.png', size: 96 },
  { folder: 'mipmap-xxhdpi', name: 'ic_launcher.png', size: 144 },
  { folder: 'mipmap-xxhdpi', name: 'ic_launcher_round.png', size: 144 },
  { folder: 'mipmap-xxxhdpi', name: 'ic_launcher.png', size: 192 },
  { folder: 'mipmap-xxxhdpi', name: 'ic_launcher_round.png', size: 192 }
];

function createIcon(size) {
  const canvas = createCanvas(size, size);
  const ctx = canvas.getContext('2d');

  // Create gradient background
  const gradient = ctx.createLinearGradient(0, 0, size, size);
  gradient.addColorStop(0, '#1e40af'); // Blue 800
  gradient.addColorStop(0.5, '#3b82f6'); // Blue 500
  gradient.addColorStop(1, '#93c5fd'); // Blue 300

  // Draw background circle
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size / 2 - (size * 0.05), 0, Math.PI * 2);
  ctx.fill();

  // Add inner circle for depth
  ctx.fillStyle = '#ffffff';
  ctx.globalAlpha = 0.2;
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size / 3, 0, Math.PI * 2);
  ctx.fill();

  // Reset alpha
  ctx.globalAlpha = 1;

  // Draw the letter 'M' for Majestic
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold ${Math.floor(size * 0.4)}px Arial, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Add text shadow
  ctx.fillStyle = '#000000';
  ctx.globalAlpha = 0.3;
  ctx.fillText('M', size / 2 + (size * 0.005), size / 2 + (size * 0.005));

  // Draw main text
  ctx.fillStyle = '#ffffff';
  ctx.globalAlpha = 1;
  ctx.fillText('M', size / 2, size / 2);

  return canvas.toBuffer('image/png');
}

function generateIosIcons() {
  console.log('📱 Generating iOS icons...');
  
  const iosDir = path.join(__dirname, 'ios', 'majestic', 'Images.xcassets', 'AppIcon.appiconset');
  
  // Ensure directory exists
  if (!fs.existsSync(iosDir)) {
    fs.mkdirSync(iosDir, { recursive: true });
  }

  // Generate each iOS icon size
  iosSizes.forEach(({ name, size }) => {
    const buffer = createIcon(size);
    const filePath = path.join(iosDir, name);
    fs.writeFileSync(filePath, buffer);
    console.log(`   ✅ Created ${name} (${size}x${size})`);
  });

  // Update Contents.json
  const contentsJson = {
    "images": [
      { "idiom": "iphone", "scale": "2x", "size": "20x20", "filename": "icon-20@2x.png" },
      { "idiom": "iphone", "scale": "3x", "size": "20x20", "filename": "icon-20@3x.png" },
      { "idiom": "iphone", "scale": "2x", "size": "29x29", "filename": "icon-29@2x.png" },
      { "idiom": "iphone", "scale": "3x", "size": "29x29", "filename": "icon-29@3x.png" },
      { "idiom": "iphone", "scale": "2x", "size": "40x40", "filename": "icon-40@2x.png" },
      { "idiom": "iphone", "scale": "3x", "size": "40x40", "filename": "icon-40@3x.png" },
      { "idiom": "iphone", "scale": "2x", "size": "60x60", "filename": "icon-60@2x.png" },
      { "idiom": "iphone", "scale": "3x", "size": "60x60", "filename": "icon-60@3x.png" },
      { "idiom": "ios-marketing", "scale": "1x", "size": "1024x1024", "filename": "icon-1024.png" }
    ],
    "info": {
      "author": "xcode",
      "version": 1
    }
  };

  fs.writeFileSync(path.join(iosDir, 'Contents.json'), JSON.stringify(contentsJson, null, 2));
  console.log('   ✅ Updated Contents.json');
}

function generateAndroidIcons() {
  console.log('🤖 Generating Android icons...');
  
  const androidResDir = path.join(__dirname, 'android', 'app', 'src', 'main', 'res');
  
  // Generate each Android icon size
  androidSizes.forEach(({ folder, name, size }) => {
    const buffer = createIcon(size);
    const folderPath = path.join(androidResDir, folder);
    
    // Ensure directory exists
    if (!fs.existsSync(folderPath)) {
      fs.mkdirSync(folderPath, { recursive: true });
    }
    
    const filePath = path.join(folderPath, name);
    fs.writeFileSync(filePath, buffer);
    console.log(`   ✅ Created ${folder}/${name} (${size}x${size})`);
  });
}

function main() {
  console.log('🎨 Generating app icons from source...\n');
  
  // Check if source icon exists
  const sourceIconPath = path.join(__dirname, 'assets', 'icon.png');
  if (!fs.existsSync(sourceIconPath)) {
    console.error('❌ Source icon not found at assets/icon.png');
    console.log('Please run the icon creation script first.');
    process.exit(1);
  }
  
  try {
    generateIosIcons();
    console.log('');
    generateAndroidIcons();
    
    console.log('\n✅ All icons generated successfully!');
    console.log('\n📁 Generated files:');
    console.log('   iOS: ios/majestic/Images.xcassets/AppIcon.appiconset/');
    console.log('   Android: android/app/src/main/res/mipmap-*/');
    console.log('\n🚀 Ready for TestFlight and Play Store!');
    
  } catch (error) {
    console.error('❌ Error generating icons:', error.message);
    process.exit(1);
  }
}

main();
