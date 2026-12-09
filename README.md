# موقع عسل النقاء (honeynaqaa.com)

موقع React + Vite + Tailwind على Cloudflare Workers: الصفحات من مجلد dist، والطلبات والحسابات ولوحة التحكم من worker/ مع قاعدة بيانات D1.

## تشغيل محلي
    npm install
    npm run dev

## فحص وبناء الموقع
    npm run typecheck  # فحص أخطاء الكود (الموقع والسيرفر)
    npm run build      # الناتج في مجلد dist

## النشر
- Cloudflare Workers (Import a repository): Build command = `npm run build` ، Deploy command = `npx wrangler deploy` (الإعدادات بملف wrangler.jsonc).
  أي push على main بينشر الموقع مباشرة.
