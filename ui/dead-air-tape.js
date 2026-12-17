// DEAD AIR 2 (Dec 2026): play the magnetic recording at home. The reel's contents appear line by line
// (data/dead-air-recording.js) with quiet Morse beeps through Web Audio when sound is on, then BIT's
// reaction and the lead it leaves. Classic script; attaches window.PRDeadAirTape. The popup frame is the
// shared overlay() in app.js (AGENTS.md: one popup component); this only fills and drives its content.
(function(){
  "use strict";
  if(typeof window === "undefined" || typeof document === "undefined") return;
  var ctx = null, DOT = .09;
  function esc(s){ return String(s == null ? "" : s).replace(/[&<>"']/g, function(c){ return {"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c]; }); }
  function data(){ return window.DATA && window.DATA.deadAirRecording; }
  function level(){
    var a = window.PR_AUDIO, s = a && a.settings;
    if(!s || s.muted || s.sfxMuted) return 0;
    return (s.master == null ? 1 : s.master) * (s.sfx == null ? 1 : s.sfx);
  }
  function beep(morse){
    var v = level(); if(!v) return;
    try{
      ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
      if(ctx.state === "suspended") ctx.resume();
      var t = ctx.currentTime + .05, g = ctx.createGain(), o = ctx.createOscillator();
      o.type = "sine"; o.frequency.value = 690; g.gain.value = 0; o.connect(g); g.connect(ctx.destination);
      for(var i = 0; i < morse.length; i++){
        var c = morse[i];
        if(c === " "){ t += DOT * 3; continue; }
        var len = c === "-" ? DOT * 3 : DOT;
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.05 * v, t + .008);
        g.gain.setValueAtTime(.05 * v, t + len - .008); g.gain.linearRampToValueAtTime(0, t + len);
        t += len + DOT;
      }
      o.start(); o.stop(t + .05);
    }catch(e){}
  }
  function lineHtml(l){ return (l.morse ? '<code>' + esc(l.morse) + '</code>' : '') + '<span>' + esc(l.text) + '</span>'; }
  // Markup for overlay(html, ...): a .bpop card, so overlay() adds the shared frame and close badge.
  function markup(){
    var R = data(); if(!R) return "";
    return '<div class="bpop da-tape">' +
      '<div class="da-tape-head"><b>' + esc(R.title) + '</b><span>' + esc(R.label) + '</span></div>' +
      '<div class="da-tape-deck" aria-hidden="true"><i class="da-reel"></i><i class="da-tape-band"></i><i class="da-reel"></i></div>' +
      '<div class="da-tape-meter" aria-hidden="true"><i></i></div>' +
      '<ol class="da-tape-lines" aria-live="polite"></ol>' +
      '<div class="da-tape-bit" hidden><img src="assets/production/bit-narrator/bust-tilt-skeptical-v1.webp" alt="BIT"><p></p></div>' +
      '<div class="da-tape-lead" hidden></div>' +
      '<div class="da-tape-actions"><button type="button" class="ghost da-tape-skip">SKIP</button><button type="button" class="primary da-tape-done" data-close hidden>GOT IT</button></div>' +
    '</div>';
  }
  // Drive the card inside `root` (the overlay element). Returns stop() for the caller's close hook.
  function start(root){
    var R = data(), card = root && root.querySelector(".da-tape"); if(!R || !card) return function(){};
    var timers = [], list = card.querySelector(".da-tape-lines"), meter = card.querySelector(".da-tape-meter");
    function stop(){ timers.forEach(clearTimeout); timers = []; }
    function finish(){
      stop(); card.classList.add("stopped");
      list.innerHTML = R.lines.map(function(l){ return '<li class="on">' + lineHtml(l) + '</li>'; }).join("");
      var bit = card.querySelector(".da-tape-bit"); bit.hidden = false; bit.querySelector("p").textContent = R.bit;
      var lead = card.querySelector(".da-tape-lead"); lead.hidden = false; lead.innerHTML = '<b>' + esc(R.lead.label) + '</b> ' + esc(R.lead.text);
      card.querySelector(".da-tape-skip").hidden = true; card.querySelector(".da-tape-done").hidden = false;
    }
    R.lines.forEach(function(l){
      timers.push(setTimeout(function(){
        var li = document.createElement("li"); li.innerHTML = lineHtml(l); list.appendChild(li);
        requestAnimationFrame(function(){ li.classList.add("on"); });
        if(l.morse){ beep(l.morse); meter.classList.add("hot"); timers.push(setTimeout(function(){ meter.classList.remove("hot"); }, 1600)); }
      }, l.at * 1000));
    });
    timers.push(setTimeout(finish, R.endAt * 1000));
    card.querySelector(".da-tape-skip").onclick = finish;
    return stop;
  }
  window.PRDeadAirTape = { markup: markup, start: start };
})();
