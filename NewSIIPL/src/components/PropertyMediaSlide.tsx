import React, { useEffect, useMemo, useState } from 'react';
import { Platform, StyleSheet, View, ViewStyle } from 'react-native';
import Video from 'react-native-video';
import { WebView } from 'react-native-webview';
import { colors } from '../theme';
import { RemoteImage } from './RemoteImage';
import { AppText } from './AppText';
import { Icon } from './Icon';

interface Props {
  uri: string;
  fallbackUri?: string;
  isVideo: boolean;
  style?: ViewStyle;
  aspectRatio: number;
  isActive?: boolean;
}

export function PropertyMediaSlide({ uri, fallbackUri, isVideo, style, aspectRatio, isActive = true }: Props) {
  const [videoError, setVideoError] = useState(false);
  const [readyToMount, setReadyToMount] = useState(false);
  const cleanUri = typeof uri === 'string' ? uri.trim() : '';
  const hasPlayableVideoUri = /^https?:\/\//i.test(cleanUri);

  const webVideoSource = useMemo(() => {
    const escapedUri = cleanUri
      .replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
    const autoplayAttrs = isActive ? 'autoplay' : '';
    return {
      html: `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no"><style>
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
html,body{margin:0;width:100%;height:100%;overflow:hidden;background:#111;font-family:-apple-system,BlinkMacSystemFont,sans-serif;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}
.wrap{position:relative;width:100%;height:100%;background:#111;display:flex;align-items:center;justify-content:center}
video{display:block;width:100%;height:100%;object-fit:contain;background:#111;pointer-events:none}
.tap-layer{position:absolute;inset:0;z-index:2}
.center-controls{position:absolute;z-index:3;display:flex;align-items:center;gap:22px;opacity:1;transition:opacity .2s ease}
.center-controls.hidden{opacity:0;pointer-events:none}
.cbtn{width:46px;height:46px;border-radius:23px;border:none;background:rgba(0,0,0,.58);color:#fff;font-size:13px;font-weight:700;display:flex;align-items:center;justify-content:center;cursor:pointer}
.cbtn.play{width:56px;height:56px;border-radius:28px;font-size:20px;background:rgba(115,0,0,.88);border:1.5px solid rgba(255,255,255,.55)}
.bar{position:absolute;left:0;right:0;bottom:0;z-index:4;padding:18px 12px 10px;background:linear-gradient(transparent,rgba(0,0,0,.82));display:flex;align-items:center;gap:8px}
.bicon{height:30px;min-width:30px;padding:0 6px;border-radius:8px;border:none;background:rgba(255,255,255,.16);color:#fff;font-size:12px;font-weight:700;display:flex;align-items:center;justify-content:center;cursor:pointer;flex-shrink:0}
.time{color:#fff;font-size:11px;font-weight:600;white-space:nowrap;flex-shrink:0;font-variant-numeric:tabular-nums}
.seek{flex:1;min-width:40px;height:4px;accent-color:#dc2626;cursor:pointer}
</style></head><body oncontextmenu="return false;">
<div class="wrap" id="wrap">
  <video id="v" src="${escapedUri}" playsinline webkit-playsinline ${autoplayAttrs} preload="auto" disablePictureInPicture></video>
  <div class="tap-layer" id="tap"></div>
  <div class="center-controls" id="cc">
    <button class="cbtn" id="rw" type="button">-10s</button>
    <button class="cbtn play" id="pp" type="button">❚❚</button>
    <button class="cbtn" id="ff" type="button">+10s</button>
  </div>
  <div class="bar" id="bar">
    <button class="bicon" id="bpp" type="button">❚❚</button>
    <span class="time" id="tm">0:00 / 0:00</span>
    <input class="seek" id="sk" type="range" min="0" max="100" step="0.1" value="0" />
    <button class="bicon" id="spd" type="button">1x</button>
    <button class="bicon" id="mut" type="button">🔊</button>
    <button class="bicon" id="fs" type="button">⛶</button>
  </div>
</div>
<script>
(function(){
  var v=document.getElementById('v'),cc=document.getElementById('cc'),pp=document.getElementById('pp'),bpp=document.getElementById('bpp'),rw=document.getElementById('rw'),ff=document.getElementById('ff'),sk=document.getElementById('sk'),tm=document.getElementById('tm'),spd=document.getElementById('spd'),mut=document.getElementById('mut'),fs=document.getElementById('fs'),tap=document.getElementById('tap');
  var rates=[1,1.25,1.5,2],ri=0,hideTimer=null,seeking=false;
  function fmt(s){if(!isFinite(s)||s<0)return '0:00';var m=Math.floor(s/60),sec=Math.floor(s%60);return m+':'+(sec<10?'0':'')+sec;}
  function syncBtn(){var icon=v.paused?'▶':'❚❚';pp.textContent=icon;bpp.textContent=icon;mut.textContent=v.muted?'🔇':'🔊';}
  function showControls(){cc.classList.remove('hidden');clearTimeout(hideTimer);if(!v.paused){hideTimer=setTimeout(function(){cc.classList.add('hidden');},2200);}}
  function togglePlay(){if(v.paused){v.play().catch(function(){});}else{v.pause();}syncBtn();showControls();}
  tap.addEventListener('click',function(){if(cc.classList.contains('hidden')){showControls();}else{togglePlay();}});
  pp.addEventListener('click',function(e){e.stopPropagation();togglePlay();});
  bpp.addEventListener('click',function(e){e.stopPropagation();togglePlay();});
  rw.addEventListener('click',function(e){e.stopPropagation();v.currentTime=Math.max(0,(v.currentTime||0)-10);showControls();});
  ff.addEventListener('click',function(e){e.stopPropagation();v.currentTime=Math.min(v.duration||99999,(v.currentTime||0)+10);showControls();});
  spd.addEventListener('click',function(e){e.stopPropagation();ri=(ri+1)%rates.length;v.playbackRate=rates[ri];spd.textContent=rates[ri]+'x';showControls();});
  mut.addEventListener('click',function(e){e.stopPropagation();v.muted=!v.muted;syncBtn();showControls();});
  fs.addEventListener('click',function(e){e.stopPropagation();if(v.webkitEnterFullscreen){try{v.webkitEnterFullscreen();}catch(err){}}else if(v.requestFullscreen){v.requestFullscreen().catch(function(){});}showControls();});
  sk.addEventListener('input',function(e){e.stopPropagation();seeking=true;if(v.duration){v.currentTime=(parseFloat(sk.value)/100)*v.duration;}showControls();});
  sk.addEventListener('change',function(e){e.stopPropagation();seeking=false;});
  v.addEventListener('timeupdate',function(){if(!seeking&&v.duration){sk.value=(v.currentTime/v.duration)*100;}tm.textContent=fmt(v.currentTime)+' / '+fmt(v.duration);});
  v.addEventListener('loadedmetadata',function(){tm.textContent=fmt(v.currentTime)+' / '+fmt(v.duration);syncBtn();});
  v.addEventListener('play',function(){syncBtn();showControls();});
  v.addEventListener('pause',function(){syncBtn();cc.classList.remove('hidden');clearTimeout(hideTimer);});
  v.addEventListener('error',function(){window.ReactNativeWebView&&window.ReactNativeWebView.postMessage('video-error');});
  document.addEventListener('contextmenu',function(e){e.preventDefault();},false);
  v.muted=false;v.volume=1;
  if(${isActive ? 'true' : 'false'}){v.play().catch(function(){v.muted=true;v.play().catch(function(){});syncBtn();});}
  syncBtn();showControls();
})();
</script></body></html>`,
    };
  }, [cleanUri, isActive]);

  useEffect(() => {
    setVideoError(false);
  }, [cleanUri]);

  useEffect(() => {
    if (!isVideo || !hasPlayableVideoUri) return;
    const timer = setTimeout(() => {
      setReadyToMount(true);
    }, 180);
    return () => clearTimeout(timer);
  }, [hasPlayableVideoUri, isVideo]);

  if (!isVideo) {
    return <RemoteImage uri={cleanUri} fallbackUri={fallbackUri} style={style} aspectRatio={aspectRatio} />;
  }

  if (!hasPlayableVideoUri || videoError) {
    return (
      <View style={[styles.videoPlaceholder, style, { aspectRatio }]}>
        <Icon name="video" size={32} color={colors.white} />
        <AppText variant="caption" color={colors.white}>
          {videoError ? 'Video could not be played' : 'Video unavailable'}
        </AppText>
      </View>
    );
  }

  if (!readyToMount) {
    return (
      <View style={[styles.videoPlaceholder, style, { aspectRatio }]}>
        <Icon name="video" size={28} color={colors.white} />
        <AppText variant="caption" color={colors.white}>
          Loading video...
        </AppText>
        <View pointerEvents="none" style={styles.videoBadge}>
          <Icon name="video" size={13} color={colors.white} />
          <AppText variant="caption" color={colors.white} style={styles.videoBadgeText}>VIDEO</AppText>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.videoFrame, style, { aspectRatio }]}>
      {Platform.OS === 'ios' ? (
        <WebView
          source={webVideoSource}
          style={StyleSheet.absoluteFill}
          javaScriptEnabled
          allowsInlineMediaPlayback
          mediaPlaybackRequiresUserAction={false}
          scrollEnabled={false}
          bounces={false}
          allowsLinkPreview={false}
          onShouldStartLoadWithRequest={req => req.url === 'about:blank' || req.url.startsWith('data:')}
          onMessage={event => {
            if (event.nativeEvent.data === 'video-error') setVideoError(true);
          }}
          onError={() => setVideoError(true)}
        />
      ) : (
        <Video
          source={{ uri: cleanUri }}
          style={StyleSheet.absoluteFill}
          resizeMode="cover"
          controls
          paused={!isActive}
          playInBackground={false}
          playWhenInactive={false}
          useTextureView
          shutterColor="transparent"
          onError={() => setVideoError(true)}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  videoFrame: {
    overflow: 'hidden',
    backgroundColor: '#111111',
  },
  videoPlaceholder: {
    justifyContent: 'center',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#111111',
  },
  playCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: 'rgba(115, 0, 0, 0.9)',
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.7)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  videoBadge: {
    position: 'absolute',
    top: 10,
    right: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 12,
    backgroundColor: 'rgba(0,0,0,0.65)',
  },
  videoBadgeText: {
    fontSize: 10,
    fontWeight: '800',
  },
});
