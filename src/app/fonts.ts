import localFont from 'next/font/local';

// The two typefaces, shared by the root layout and global-error (which renders its own <html>).

export const bigShoulders = localFont({
  src: './fonts/bigshoulders.woff2',
  weight: '500 900',
  variable: '--font-bigshoulders',
  display: 'swap',
});

export const sofiaSans = localFont({
  src: './fonts/sofiasans.woff2',
  weight: '400 800',
  variable: '--font-sofiasans',
  display: 'swap',
});

/**
 * Light or dark before the first paint (src/lib/theme.ts says the rules): the choice kept in
 * localStorage `trackr:theme`, else the system setting, which it then follows until someone picks.
 * Also sets the theme-color metas (the status bar), again once the head is parsed and whenever
 * Next adds them back on a client navigation, and follows a choice made in another tab. Colours: each theme's `--background` (THEME_COLOR in theme.ts).
 */
export const themeScript = `(function(){var r=document.documentElement,k='trackr:theme',m=window.matchMedia('(prefers-color-scheme: light)');function p(){var t=null;try{t=localStorage.getItem(k)}catch(e){}return t==='light'||t==='dark'?t:m.matches?'light':'dark'}function s(){var t=p();r.setAttribute('data-theme',t);var c=t==='light'?'#E8E6E1':'#141312';document.querySelectorAll('meta[name="theme-color"]').forEach(function(e){e.setAttribute('content',c)})}s();m.addEventListener('change',s);document.addEventListener('DOMContentLoaded',s);new MutationObserver(function(l){for(var i=0;i<l.length;i++)for(var j=0;j<l[i].addedNodes.length;j++){var n=l[i].addedNodes[j];if(n.nodeName==='META'&&n.getAttribute('name')==='theme-color'){s();return}}}).observe(document.head,{childList:true});window.addEventListener('storage',function(e){if(e.key===k||e.key===null)s()})})();`;
