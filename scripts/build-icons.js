const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const iconNames = `droplet house list-checks sparkles calendar-clock audio-lines timer inbox circle-arrow-down clipboard sticky-note gauge layout-grid pin pin-off chevron-up chevron-down chevron-left chevron-right battery-charging battery settings clock check circle-check circle circle-dashed plus minus x trash-2 flag hash list-filter calendar-days calendar chart-no-axes-column play pause skip-back skip-forward book-open radio square-play volume-2 volume-x list-music monitor moon-star sunrise sun sunset cloud-sun moon briefcase plane gift cake heart star graduation-cap alarm-clock rotate-ccw refresh-cw share copy folder-open file file-image file-video file-music file-text file-archive file-code file-plus-2 search arrow-down-right terminal message-square laptop cpu memory-stick globe arrow-down arrow-up hard-drive coffee zap contrast mic mic-off pipette scan-text monitor-down camera circle-dot lock-keyhole maximize-2 external-link square-pen panel-top circle-help save folder activity wifi circle-pause square mouse-pointer-2 notebook-pen download arrow-right repeat layout-dashboard`.split(' ');

const icons = {};
for (const name of iconNames) {
  const filePath = path.join(root, 'node_modules', 'lucide-static', 'icons', `${name}.svg`);
  if (!fs.existsSync(filePath)) throw new Error(`Missing icon: ${name}`);
  icons[name] = fs.readFileSync(filePath, 'utf8').split(/<svg[^>]*>/)[1].split('</svg>')[0].trim();
}

fs.writeFileSync(path.join(root, 'src', 'icons.js'), 'const glyphs=' + JSON.stringify(icons));
console.log(`Generated src/icons.js with ${iconNames.length} Lucide icons.`);
