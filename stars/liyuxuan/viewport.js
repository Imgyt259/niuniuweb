'use strict';
const frame = document.querySelector('iframe');
function fit() {
  const zoom = Math.min(innerWidth / frame.width, innerHeight / frame.height, 1.25);
  frame.style.transform = 'scale(' + zoom + ')';
  frame.style.left = (innerWidth - frame.width * zoom) / 2 + 'px';
  frame.style.top = (innerHeight - frame.height * zoom) / 2 + 'px';
}
fit();
window.addEventListener('resize', fit);
