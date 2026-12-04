# Font Kanit Integration Guide

## Changes Made

### 1. ✅ Kanit Font Integration
- Created `asset/css/kanit-font.css` with Kanit font import from Google Fonts
- Font weights supported: 100, 300, 400, 500, 600, 700, 800, 900
- Automatically loads from CDN (no installation required)

### 2. ✅ Font Size Increases
All text across the application has been increased:
- **Base font**: 16px (from 14px)
- **Page titles**: 32px (from 24px)
- **Button text**: 13px (from 11px)
- **Table text**: 12px (from 10px)
- **Labels**: 12px (from 10px)
- **Navigation items**: 15px (from 13px)

### 3. ✅ Font Family Priority
```
Kanit → DM Sans → Noto Sans Thai → sans-serif
```

### 4. ✅ Files Modified
- `public/fefo.html` - Added kanit-font.css link
- `asset/css/fefo.input.css` - Added Kanit import and size overrides
- `asset/css/kanit-font.css` - New file with detailed font size settings

## Implementation Details

### CSS Cascade
1. **kanit-font.css** loads Kanit from Google Fonts
2. **fefo.input.css** sets Tailwind and applies Kanit to all elements
3. **tailwind.css** gets compiled with the new sizes
4. **fefo.css** (original) remains for styling

### Browser Compatibility
- Works on all modern browsers (Chrome, Firefox, Safari, Edge)
- Fonts load from Google Fonts CDN
- Fallback to system fonts if CDN unavailable

### Performance
- Google Fonts optimized delivery
- CSS files are minified in production
- Font loading is non-blocking

## How to Use

### No additional setup required!
1. Run `npm run build:css` to rebuild CSS
2. Run `npm start` to launch
3. Kanit font will display automatically

### Customization
To adjust font sizes further, edit `asset/css/kanit-font.css`:

```css
/* Change base font size */
:root {
  font-size: 18px; /* increase or decrease */
}

/* Change specific element sizes */
.page-heading h1 {
  font-size: 36px !important; /* adjust as needed */
}
```

### Remove Kanit (if needed)
1. Delete the import line from `asset/css/fefo.input.css`
2. Remove `<link rel="stylesheet" href="/asset/css/kanit-font.css">` from `public/fefo.html`
3. Run `npm run build:css` to rebuild

## Font Weights Available

Use in your CSS:
```css
font-weight: 100; /* Thin */
font-weight: 300; /* Light */
font-weight: 400; /* Regular */
font-weight: 500; /* Medium */
font-weight: 600; /* SemiBold */
font-weight: 700; /* Bold */
font-weight: 800; /* ExtraBold */
font-weight: 900; /* Black */
```

## Testing

After implementing:
```bash
npm run build:css    # Rebuild with new fonts
npm start           # Launch application
```

Check in browser:
- Font should be **Kanit** (not DM Sans)
- Text should be **noticeably larger**
- All Thai characters should display clearly
- Dark mode should also work with Kanit

## Troubleshooting

### Font not appearing?
- Clear browser cache (Ctrl+Shift+Delete)
- Rebuild CSS: `npm run build:css`
- Check network tab in DevTools for font loading

### Font too large/small?
- Edit sizes in `asset/css/kanit-font.css`
- Rebuild CSS: `npm run build:css`

### Slow font loading?
- Google Fonts should cache quickly
- Use `font-display: swap` (already included)
- Consider downloading fonts locally if needed

## Next Steps

1. ✅ Rebuild CSS: `npm run build:css`
2. ✅ Start application: `npm start`
3. ✅ Verify Kanit font is displaying
4. ✅ Adjust sizes if needed in `kanit-font.css`

---

**Status: Ready to Use** ✓

The Kanit font is now integrated and all font sizes have been increased throughout the application.
