/**
 * Zussy Archive — Pan & Zoom Image Viewer
 * Zoom via slider and +/- buttons. Drag to pan. Touch pinch supported.
 * No scroll wheel — avoids cross-browser inconsistencies.
 */

(function () {
  'use strict';

  function initViewer(container) {
    var canvas     = container.querySelector('.viewer-main');
    var img        = container.querySelector('.viewer-main img');
    var thumbs     = container.querySelectorAll('.viewer-thumbnails img');
    var btnZoomIn  = container.querySelector('[data-action="zoom-in"]');
    var btnZoomOut = container.querySelector('[data-action="zoom-out"]');
    var btnReset   = container.querySelector('[data-action="reset"]');
    var btnFS      = container.querySelector('[data-action="fullscreen"]');
    var slider     = container.querySelector('[data-action="zoom-slider"]');

    var scale    = 1;
    var fitScale = 1;   // scale when fitted — slider midpoint maps here
    var ox = 0, oy = 0;

    var MIN_SCALE = 0.05;
    var MAX_SCALE = 12;

    // ── Render ───────────────────────────────────────────────
    function render() {
      img.style.transformOrigin = '0 0';
      img.style.transform = 'translate(' + ox + 'px,' + oy + 'px) scale(' + scale + ')';
    }

    // ── Fit ──────────────────────────────────────────────────
    function fit() {
      var cw = canvas.clientWidth;
      var ch = canvas.clientHeight;
      var iw = img.naturalWidth;
      var ih = img.naturalHeight;
      if (!cw || !ch || !iw || !ih) return;
      fitScale = Math.min(cw / iw, ch / ih);
      scale    = fitScale;
      ox       = (cw - iw * scale) / 2;
      oy       = (ch - ih * scale) / 2;
      if (slider) slider.value = 50;  // midpoint = fitted
      render();
    }

    // ── Set scale keeping canvas center fixed ────────────────
    function setScale(newScale) {
      newScale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, newScale));
      var cx = canvas.clientWidth  / 2;
      var cy = canvas.clientHeight / 2;
      var r  = newScale / scale;
      ox     = cx + r * (ox - cx);
      oy     = cy + r * (oy - cy);
      scale  = newScale;
      render();
    }

    // ── Slider → scale mapping ────────────────────────────────
    // Slider 0–49   maps fitScale → MIN_SCALE  (zoom out range)
    // Slider 50     maps exactly to fitScale    (reset)
    // Slider 51–100 maps fitScale → MAX_SCALE  (zoom in range)
    function sliderToScale(val) {
      val = parseInt(val, 10);
      if (val === 50) return fitScale;
      if (val < 50) {
        // 50→0 maps fitScale→MIN_SCALE exponentially
        var t = (50 - val) / 50;  // 0..1
        return fitScale * Math.pow(MIN_SCALE / fitScale, t);
      } else {
        // 50→100 maps fitScale→MAX_SCALE exponentially
        var t = (val - 50) / 50;  // 0..1
        return fitScale * Math.pow(MAX_SCALE / fitScale, t);
      }
    }

    function scaleToSlider(s) {
      if (Math.abs(s - fitScale) < 0.0001) return 50;
      if (s < fitScale) {
        var t = Math.log(s / fitScale) / Math.log(MIN_SCALE / fitScale);
        return Math.round(50 - t * 50);
      } else {
        var t = Math.log(s / fitScale) / Math.log(MAX_SCALE / fitScale);
        return Math.round(50 + t * 50);
      }
    }

    // ── Image loading ────────────────────────────────────────
    img.addEventListener('load', fit);

    // ── Thumbnails ───────────────────────────────────────────
    [].forEach.call(thumbs, function(thumb) {
      thumb.addEventListener('click', function() {
        [].forEach.call(thumbs, function(t) { t.classList.remove('active'); });
        thumb.classList.add('active');
        img.src = thumb.dataset.src;
      });
    });
    if (thumbs.length) thumbs[0].classList.add('active');

    // ── Buttons ──────────────────────────────────────────────
    if (btnZoomIn) {
      btnZoomIn.addEventListener('click', function() {
        setScale(scale * 1.5);
        if (slider) slider.value = scaleToSlider(scale);
      });
    }

    if (btnZoomOut) {
      btnZoomOut.addEventListener('click', function() {
        setScale(scale / 1.5);
        if (slider) slider.value = scaleToSlider(scale);
      });
    }

    if (btnReset) {
      btnReset.addEventListener('click', fit);
    }

    // ── Slider ───────────────────────────────────────────────
    if (slider) {
      slider.addEventListener('input', function() {
        setScale(sliderToScale(this.value));
      });
    }

    // ── Fullscreen ───────────────────────────────────────────
    var isFullscreen = false;

    function enterFullscreen() {
      isFullscreen = true;
      container.classList.add('is-fullscreen');
      document.body.style.overflow = 'hidden';
      if (btnFS) btnFS.textContent = '✕ Exit';
      setTimeout(fit, 50);  // re-fit to new dimensions
    }

    function exitFullscreen() {
      isFullscreen = false;
      container.classList.remove('is-fullscreen');
      document.body.style.overflow = '';
      if (btnFS) btnFS.textContent = '⤢ Fullscreen';
      setTimeout(fit, 50);
    }

    if (btnFS) {
      btnFS.addEventListener('click', function() {
        if (isFullscreen) exitFullscreen(); else enterFullscreen();
      });
    }

    // Escape key exits fullscreen
    document.addEventListener('keydown', function(e) {
      if (e.key === 'Escape' && isFullscreen) exitFullscreen();
    });

    // ── Mouse drag ───────────────────────────────────────────
    var dragging = false, mx0, my0, ox0, oy0;

    canvas.addEventListener('mousedown', function(e) {
      if (e.button !== 0) return;
      dragging = true;
      mx0 = e.clientX; my0 = e.clientY;
      ox0 = ox;        oy0 = oy;
      canvas.style.cursor = 'grabbing';
      e.preventDefault();
    });

    window.addEventListener('mousemove', function(e) {
      if (!dragging) return;
      ox = ox0 + (e.clientX - mx0);
      oy = oy0 + (e.clientY - my0);
      render();
    });

    window.addEventListener('mouseup', function() {
      if (!dragging) return;
      dragging = false;
      canvas.style.cursor = 'grab';
    });

    // ── Touch pinch + drag ───────────────────────────────────
    var lastDist = null, lastMx, lastMy;

    canvas.addEventListener('touchstart', function(e) {
      if (e.touches.length === 2) {
        var t0 = e.touches[0], t1 = e.touches[1];
        var rect = canvas.getBoundingClientRect();
        lastDist = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY);
        lastMx   = ((t0.clientX + t1.clientX) / 2) - rect.left;
        lastMy   = ((t0.clientY + t1.clientY) / 2) - rect.top;
        dragging = false;
      } else if (e.touches.length === 1) {
        dragging = true;
        mx0 = e.touches[0].clientX; my0 = e.touches[0].clientY;
        ox0 = ox; oy0 = oy;
        lastDist = null;
      }
    }, { passive: true });

    canvas.addEventListener('touchmove', function(e) {
      e.preventDefault();
      if (e.touches.length === 2 && lastDist !== null) {
        var t0   = e.touches[0], t1 = e.touches[1];
        var rect = canvas.getBoundingClientRect();
        var dist = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY);
        var mx   = ((t0.clientX + t1.clientX) / 2) - rect.left;
        var my   = ((t0.clientY + t1.clientY) / 2) - rect.top;
        // pan by midpoint delta first, then zoom
        ox += mx - lastMx;
        oy += my - lastMy;
        render();
        var newScale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale * dist / lastDist));
        var r = newScale / scale;
        ox = mx + r * (ox - mx);
        oy = my + r * (oy - my);
        scale = newScale;
        render();
        if (slider) slider.value = scaleToSlider(scale);
        lastDist = dist; lastMx = mx; lastMy = my;
      } else if (e.touches.length === 1 && dragging) {
        ox = ox0 + (e.touches[0].clientX - mx0);
        oy = oy0 + (e.touches[0].clientY - my0);
        render();
      }
    }, { passive: false });

    canvas.addEventListener('touchend', function() {
      dragging = false; lastDist = null;
    });

    // ── Init ─────────────────────────────────────────────────
    window.addEventListener('load', fit);
    if (img.complete && img.naturalWidth) fit();
  }

  document.addEventListener('DOMContentLoaded', function() {
    [].forEach.call(document.querySelectorAll('.image-viewer'), initViewer);
  });

}());
