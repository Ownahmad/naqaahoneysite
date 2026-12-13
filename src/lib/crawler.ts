/**
 * Google draws pages without a graphics card and gives up on one that never stops drawing (its URL test failed on the
 * home page only). Its crawlers get the flat shelf: the same honeys and links, no turntable and no flying bee.
 */
export const crawler = /Googlebot|Google-InspectionTool|GoogleOther|bingbot/i.test(navigator.userAgent);
