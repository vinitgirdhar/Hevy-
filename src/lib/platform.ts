/** iPhone, iPad or iPod (newer iPads call themselves a Mac with a touch screen) */
export const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
