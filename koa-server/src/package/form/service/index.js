/* eslint-disable max-len */
const path = require('path');
const fs = require('fs');
const request = require('@cypress/request').defaults({ encoding: null });
const dayjs = require('dayjs');

// 工具函数：将时间字符串或Date对象转为北京时间（UTC+8）格式
const utc = require('dayjs/plugin/utc');
const timezone = require('dayjs/plugin/timezone');

dayjs.extend(utc);
dayjs.extend(timezone);
function formatToBeijingTime(input, format = 'YYYY-MM-DD HH:mm:ss') {
  if (!input) return '';
  // 统一转为Asia/Shanghai时区
  return dayjs(input).tz('Asia/Shanghai').format(format);
}
// eslint-disable-next-line import/extensions
const pdfMake = require('../../../../util/pdfmake/build/pdfmake.js');
const vfs = require('../../../../util/pdfmake/build/vfs_fonts');

pdfMake.addVirtualFileSystem(vfs);

pdfMake.fonts = {
  pingfang: {
    normal: 'PingFang-SC-Regular.ttf',
    bold: 'PingFang-SC-Bold.ttf',
    italics: 'PingFang-SC-Regular.ttf',
    bolditalics: 'PingFang-SC-Regular.ttf',
  },
};

// Insert zero-width space to allow breaking very long unbroken tokens
function insertSoftBreaks(str, maxRun = 32) {
  try {
    if (typeof str !== 'string' || !str) return str;
    const re = new RegExp(`\\S{${maxRun},}`, 'g');
    return str.replace(re, (m) => m.replace(new RegExp(`.{1,${maxRun}}`, 'g'), '$&\u200B'));
  } catch (e) {
    return str;
  }
}

function cellDisplayWidth(rowIndex, colIndex, table) {
  try {
    const cell = table[rowIndex][colIndex];
    const { cols } = cell;
    if (cols === 1) return cell.width;
    if (cols > 1) {
      let width = 0;
      for (let i = 0; i < cols; i += 1) {
        width += table[rowIndex][colIndex + i].width * 1;
      }
      return width;
    }
  } catch (error) {
    return 0;
  }
}
function cellDisplayHeight(rowIndex, colIndex, table) {
  try {
    const cell = table[rowIndex][colIndex];
    const { rows } = cell;
    if (rows === 1) return cell.height;
    if (rows > 1) {
      let height = 0;
      for (let i = 0; i < rows; i += 1) {
        height += table[rowIndex + i][colIndex].height * 1;
      }
      return height;
    }
  } catch (error) {
    console.log(error);
    return 0;
  }
}

function getImageFileType(filename) {
  const ext = filename.split('.').pop();
  if (ext === 'jpg' || ext === 'jpeg') {
    return 'jpeg';
  }
  return 'png';
}

async function getImage(url, key) {
  return new Promise((resolve, reject) => {
    try {
      if (url.startsWith('http')) {
        request.get(url, (error, response, body) => {
          if (error) {
            resolve({ key, data: '' });
          } else {
            const data = `data:${
              response.headers['content-type']
            };base64,${Buffer.from(body).toString('base64')}`;
            resolve({ key, data });
          }
        });
      } else {
        const data = `data:${getImageFileType(url)};base64,${fs
          .readFileSync(path.resolve(__dirname, '../../../../public', url))
          .toString('base64')}`;
        resolve({ key, data });
      }
    } catch (error) {
      console.log(`make pdf ${url}, ${key} getImage error: `, error);
      console.log(error);
      resolve({ key, data: '' });
      console.log(error);
    }
  });
}

function generateDocContent(
  tBody,
  data,
  parrallelImageQueries,
  fileId,
  pageBreakAfter = false,
  imageObject = null, // this is for frontend preview
  manualPageBreak = true, // manually break table into pages
  outline = false,
  pageOptions = {}, // { orientation, pageMargins }
) {
  // Store attachment images info
  const attachmentImages = [];
  // Normalize options from a cell's attributes (supports options/checkList/radioList)
  const normalizeOptions = (attrs = {}) => {
    try {
      const opts = attrs.options || attrs.checkList || attrs.radioList || [];
      if (!Array.isArray(opts)) return [];
      return opts
        .map((o) => {
          if (!o) return null;
          if (typeof o === 'string') return { label: o.trim(), value: o.trim() };
          const label = o.label !== undefined && o.label !== null ? String(o.label).trim() : '';
          const value = o.value !== undefined && o.value !== null ? String(o.value).trim() : label;
          return { label, value };
        })
        .filter(Boolean);
    } catch (_) {
      return [];
    }
  };
  // Convert raw value (string|array|others) to a Set of selected values for quick lookup
  const toSelectedSet = (val) => {
    try {
      if (val == null) return new Set();
      if (Array.isArray(val)) return new Set(val.map((v) => String(v).trim()));
      // support comma/、/space separated strings
      if (typeof val === 'string') {
        const parts = val
          .split(/[、,，\s]+/)
          .map((s) => s.trim())
          .filter(Boolean);
        return new Set(parts);
      }
      // fallback to single value string
      return new Set([String(val).trim()]);
    } catch (_) {
      return new Set();
    }
  };
  // Build a display text for checkbox/radio with ASCII marks (font-agnostic)
  const buildChoiceText = (type, attrs, value) => {
    const opts = normalizeOptions(attrs);
    const selected = toSelectedSet(value);
    const isRadio = String(type).toLowerCase() === 'radio';
    // 适合中文环境和 PingFang 字体的选中标记方案
    // 方案1: 使用简单可靠的 ASCII 字符 (推荐，兼容性最好)
    // const markOn = isRadio ? ' ●' : ' ■';
    // const markOff = isRadio ? '○' : '□';

    // 方案2: 使用纯中文标记 (取消注释使用)
    // const markOn = isRadio ? '◆ 是' : '▣ 是';
    // const markOff = isRadio ? '◇ 否' : '▢ 否';

    // 方案3: 使用更简洁的标记 (取消注释使用)
    const markOn = isRadio ? '(●)' : '[■]';
    const markOff = isRadio ? '( )' : '[ ]';

    // 方案4: 使用基础几何图形 (取消注释使用)
    // const markOn = isRadio ? '●' : '■';
    // const markOff = isRadio ? '○' : '□';

    // 方案5: 使用传统表格样式 (取消注释使用)
    // const markOn = isRadio ? '◆' : '▣';
    // const markOff = isRadio ? '◇' : '▢';

    if (!opts.length) {
      // no options: show raw value
      return insertSoftBreaks(value == null ? '' : String(value));
    }
    const parts = opts.map((o) => {
      const on = selected.has(String(o.value).trim()) || selected.has(String(o.label).trim());
      return `${on ? markOn : markOff} ${o.label}`;
    });
    // join with two spaces to allow wrapping while keeping compact
    return insertSoftBreaks(parts.join('  '));
  };
  const { orientation = 'portrait', pageMargins = [10, 20, 10, 10] } = pageOptions || {};
  // Optional inner insets to keep table away from page edges (pt)
  const leftInset = pageOptions && typeof pageOptions.leftInset === 'number'
    ? pageOptions.leftInset
    : 0;
  const rightInset = pageOptions && typeof pageOptions.rightInset === 'number'
    ? pageOptions.rightInset
    : 0;

  // robust unit conversion: treat editor sizes as CSS px; do not apply any fallbacks or minimums
  const px2pt = 72 / 96; // 0.75 pt per px
  const toPx = (val) => {
    const n = Number(val);
    return Number.isFinite(n) ? n : 0;
  };
  const gridLineWidth = 0.5; // pt; must match layout line width
  const fitEpsilon = pageOptions && typeof pageOptions.fitEpsilon === 'number'
    ? pageOptions.fitEpsilon
    : 20.0; // pt; safety margin to avoid right-edge clipping

  // helpers to compute border flags and line draws from tBody
  const getCellBorder = (cell) => {
    try {
      if (!cell || !cell.attributes) {
        return {
          top: false,
          left: false,
          bottom: false,
          right: false,
        };
      }
      const {
        border, borderTop, borderLeft, borderBottom, borderRight,
      } = cell.attributes;
      const isBorder = border !== 'none';
      const hasExplicit = [
        borderTop,
        borderLeft,
        borderBottom,
        borderRight,
      ].some((v) => typeof v === 'boolean');
      return hasExplicit
        ? {
          top: !!borderTop,
          left: !!borderLeft,
          bottom: !!borderBottom,
          right: !!borderRight,
        }
        : {
          top: !!isBorder,
          left: !!isBorder,
          bottom: !!isBorder,
          right: !!isBorder,
        };
    } catch (_) {
      return {
        top: false,
        left: false,
        bottom: false,
        right: false,
      };
    }
  };
  const rowsCount = (tBody || []).length;
  const colsCount = rowsCount > 0 ? (tBody[0] || []).length : 0;
  const shouldDrawHArr = new Array(Math.max(0, rowsCount + 1)).fill(false);
  const shouldDrawVArr = new Array(Math.max(0, colsCount + 1)).fill(false);
  // compute shouldDrawH
  for (let i = 0; i <= rowsCount; i += 1) {
    let draw = false;
    if (rowsCount === 0 || colsCount === 0) draw = false;
    else if (i === 0) {
      if (outline) draw = true;
      else {
        for (let c = 0; c < colsCount; c += 1) {
          const cell = tBody[0][c];
          if (getCellBorder(cell).top) {
            draw = true;
            break;
          }
        }
      }
    } else if (i === rowsCount) {
      if (outline) draw = true;
      else {
        for (let c = 0; c < colsCount; c += 1) {
          const cell = tBody[rowsCount - 1][c];
          if (getCellBorder(cell).bottom) {
            draw = true;
            break;
          }
        }
      }
    } else {
      for (let c = 0; c < colsCount; c += 1) {
        const above = tBody[i - 1][c];
        const below = tBody[i][c];
        const ab = getCellBorder(above).bottom;
        const bt = getCellBorder(below).top;
        if (ab || bt) {
          draw = true;
          break;
        }
      }
    }
    shouldDrawHArr[i] = draw;
  }
  // compute shouldDrawV
  for (let j = 0; j <= colsCount; j += 1) {
    let draw = false;
    if (rowsCount === 0 || colsCount === 0) draw = false;
    else if (j === 0) {
      if (outline) draw = true;
      else {
        for (let r = 0; r < rowsCount; r += 1) {
          const cell = tBody[r][0];
          if (getCellBorder(cell).left) {
            draw = true;
            break;
          }
        }
      }
    } else if (j === colsCount) {
      if (outline) draw = true;
      else {
        for (let r = 0; r < rowsCount; r += 1) {
          const cell = tBody[r][colsCount - 1];
          if (getCellBorder(cell).right) {
            draw = true;
            break;
          }
        }
      }
    } else {
      for (let r = 0; r < rowsCount; r += 1) {
        const left = tBody[r][j - 1];
        const right = tBody[r][j];
        const lr = getCellBorder(left).right;
        const rl = getCellBorder(right).left;
        if (lr || rl) {
          draw = true;
          break;
        }
      }
    }
    shouldDrawVArr[j] = draw;
  }
  const vLinesCount = shouldDrawVArr.filter(Boolean).length;
  const leftOuterHalf = shouldDrawVArr[0] ? gridLineWidth / 2 : 0;
  const rightOuterHalf = shouldDrawVArr[colsCount] ? gridLineWidth / 2 : 0;
  // derive raw widths from first row; do not substitute fallbacks
  const rawColWidths = (tBody[0] || []).map(
    (item) => Number(item && item.width) || 0,
  );
  const baseColsWidthPt = rawColWidths.map((w) => toPx(w) * px2pt);
  const baseTotalWidth = baseColsWidthPt.reduce((a, b) => a + b, 0);

  // pick page orientation if 'auto'
  let chosenOrientation = orientation;
  let pageSizePt;
  if (orientation === 'auto') {
    const portrait = { width: 560, height: 790 };
    const landscape = { width: 790, height: 560 };
    const availWPortrait = Math.max(
      0,
      portrait.width - (pageMargins[0] + pageMargins[2]),
    );
    const availWLandscape = Math.max(
      0,
      landscape.width - (pageMargins[0] + pageMargins[2]),
    );
    const fitPortrait = baseTotalWidth > 0 ? availWPortrait / baseTotalWidth : 1;
    const fitLandscape = baseTotalWidth > 0 ? availWLandscape / baseTotalWidth : 1;
    chosenOrientation = fitLandscape > fitPortrait ? 'landscape' : 'portrait';
    pageSizePt = chosenOrientation === 'landscape' ? landscape : portrait;
  } else {
    pageSizePt = orientation === 'landscape'
      ? { width: 720, height: 545 }
      : { width: 545, height: 720 };
  }
  // compute available dimensions based on chosen orientation
  const availableWidth = Math.max(
    0,
    pageSizePt.width - (pageMargins[0] + pageMargins[2]),
  );
  const availableHeight = Math.max(
    0,
    pageSizePt.height - (pageMargins[1] + pageMargins[3]),
  );

  // subtract vertical grid line widths from available width before scaling columns
  const effectiveAvailableWidth = Math.max(
    0,
    availableWidth
      - leftInset
      - rightInset
      - vLinesCount * gridLineWidth
      - leftOuterHalf
      - rightOuterHalf
      - fitEpsilon,
  );
  let fitScale = baseTotalWidth > 0 ? effectiveAvailableWidth / baseTotalWidth : 1;
  if (fitScale > 1.0) fitScale = 1.0;
  const colsWidth = baseColsWidthPt.map((w) => w * fitScale);
  let totalWidth = colsWidth.reduce((a, b) => a + b, 0);
  // Adjust rounding to match effectiveAvailableWidth (exclude fitEpsilon so it stays as right-side slack)
  const widthDiff = effectiveAvailableWidth - totalWidth;
  if (colsWidth.length > 0 && Math.abs(widthDiff) > 0.1) {
    // adjust the last column exactly by the difference without enforcing minimums
    const lastIdx = colsWidth.length - 1;
    colsWidth[lastIdx] += widthDiff;
    totalWidth = colsWidth.reduce((a, b) => a + b, 0);
  }
  // Debug print for width computation
  try {
    let mode = 'equal';
    if (fitScale > 1) mode = 'enlarge';
    else if (fitScale < 1) mode = 'shrink';
    const sampleCols = baseColsWidthPt
      .slice(0, 10)
      .map((w, i) => `c${i}=${w.toFixed(2)}`)
      .join(',');
    const msgParts = [];
    msgParts.push(`[PDF] page=${pageSizePt.width}x${pageSizePt.height}`);
    msgParts.push(`chosenOrientation=${chosenOrientation}`);
    msgParts.push(`margins=${JSON.stringify(pageMargins)}`);
    msgParts.push(`availableWidth=${Number(availableWidth).toFixed(2)}`);
    msgParts.push(`vLines=${vLinesCount}`);
    msgParts.push(
      `effectiveAvailableWidth=${Number(effectiveAvailableWidth).toFixed(2)}`,
    );
    msgParts.push(`outerHalves(L,R)=${leftOuterHalf},${rightOuterHalf}`);
    msgParts.push(`insets(L,R)=${leftInset},${rightInset}`);
    msgParts.push(`fitEpsilon=${fitEpsilon}`);
    msgParts.push(`baseTotalWidth=${Number(baseTotalWidth).toFixed(2)}`);
    msgParts.push(`fitScale=${Number(fitScale).toFixed(4)}`);
    msgParts.push(`finalColsSum=${Number(totalWidth).toFixed(2)}`);
    msgParts.push(
      `finalTotalWithLines=${Number(
        totalWidth + vLinesCount * gridLineWidth,
      ).toFixed(2)}`,
    );
    msgParts.push(`mode=${mode}`);
    msgParts.push(`cols=${rawColWidths.length}`);
    msgParts.push(`rawFirst10=${rawColWidths.slice(0, 10).join(',')}`);
    msgParts.push(`ptFirst10=${sampleCols}`);
    const msg = msgParts.join(' | ');
    console.log(msg);
  } catch (e) {
    /* ignore logging errors */
  }
  // tiny cell padding in points
  const cellPaddingTopPt = 1.5;
  const cellPaddingBottomPt = 1.5;
  const cellPaddingLeftPt = 1.5;
  const cellPaddingRightPt = 1.5;

  const tableData = {
    widths: colsWidth,
    heights: tBody.map((row) => {
      // choose the max starting-cell height in this row as the row height
      let maxPx = 0;
      (row || []).forEach((cell) => {
        if (!cell) return;
        // only consider real starting cells (rows >= 1)
        if (cell.rows === 0) return;
        const hPx = toPx(cell.height);
        if (hPx > maxPx) maxPx = hPx;
      });
      // no minimum height enforcement
      // include vertical paddings so total row height matches actual rendered height
      return (
        maxPx * px2pt * fitScale + (cellPaddingTopPt + cellPaddingBottomPt)
      );
    }),
    body: tBody
      .map((row, rowIndex) => {
        // let isEmptyRow = true;
        const rowRet = row.map((cell, colIndex) => {
          // 缺 attributes 的单元格以前会直接抛
          // "Cannot destructure property 'id' of 'attributes'"，看不出是哪一格
          const { attributes = {}, cols, rows } = cell || {};
          const {
            id,
            text = '',
            align,
            valign,
            fontWeight,
            fontSize,
            color: textColor,
            bgColor,
            bgcolor,
            border,
            type,
            borderTop,
            borderLeft,
            borderBottom,
            borderRight,
            fontStyle,
            textDecoration,
          } = attributes;
          const isBorder = border !== 'none';
          const hasExplicitSides = [
            borderTop,
            borderLeft,
            borderBottom,
            borderRight,
          ].some((v) => typeof v === 'boolean');
          // Prefer explicit side flags when provided; otherwise, fall back to generic border setting
          const borderObj = hasExplicitSides
            ? {
              top: !!borderTop,
              left: !!borderLeft,
              bottom: !!borderBottom,
              right: !!borderRight,
            }
            : {
              top: !!isBorder,
              left: !!isBorder,
              bottom: !!isBorder,
              right: !!isBorder,
            };
          let _text = '';
          const lowerType = (type || '').toLowerCase();
          if (
            lowerType === 'checkbox'
            || lowerType === 'radio'
            || lowerType === 'ngok_radio'
          ) {
            // Compose ASCII-marked options as text to avoid pdfmake canvas issues
            _text = buildChoiceText(lowerType, attributes || {}, data[id]);
          } else if (data[id] && type !== 'image' && type !== 'imageUpload') {
            // default: render label text + value
            // Safely convert data[id] to string to avoid circular reference issues
            let dataValue;
            if (typeof data[id] === 'object') {
              if (Array.isArray(data[id])) {
                dataValue = data[id].join('、');
              } else {
                try {
                  dataValue = JSON.stringify(data[id]);
                } catch (e) {
                  dataValue = '[对象数据]';
                }
              }
            } else {
              dataValue = String(data[id]);
            }
            _text = (text || '') + dataValue;
          } else {
            _text = text || '';
          }
          if (Array.isArray(_text)) {
            _text = _text.join('、');
          }
          const obj = {};
          if (type === 'image' && _text) {
            // images[`image-${rowIndex}-${colIndex}`] = getImage(_text);
            parrallelImageQueries.push(
              getImage(_text, `image-${rowIndex}-${colIndex}`),
            );
            if (imageObject) {
              imageObject[`image-${rowIndex}-${colIndex}`] = _text;
            }
            obj.image = `image-${rowIndex}-${colIndex}`;
            // convert display sizes to px then pt; shrink slightly (0.98) to avoid border overlap wrapping
            const wPx = toPx(cellDisplayWidth(rowIndex, colIndex, tBody));
            const hPx = toPx(cellDisplayHeight(rowIndex, colIndex, tBody));
            obj.fit = [
              wPx * px2pt * fitScale * 0.98,
              hPx * px2pt * fitScale * 0.98,
            ];
          } else if (type === 'imageUpload') {
            // Handle imageUpload type - store image info for attachment page, show count in cell
            const imageData = data[id];
            if (imageData) {
              try {
                const imageList = typeof imageData === 'string'
                  ? JSON.parse(imageData)
                  : imageData;
                if (Array.isArray(imageList) && imageList.length > 0) {
                  // Store images for attachment page
                  imageList.forEach((imagePath, index) => {
                    const attachmentKey = `attachment-${rowIndex}-${colIndex}-${index}`;
                    attachmentImages.push({
                      key: attachmentKey,
                      path: imagePath,
                      fieldId: id,
                      fieldName: text || `字段 ${id}`,
                      rowIndex,
                      colIndex,
                      imageIndex: index,
                    });
                    parrallelImageQueries.push(
                      getImage(imagePath, attachmentKey),
                    );
                  });
                  // Show image count in the cell
                  obj.text = `${imageList.length}张图片 (见附件)`;
                } else {
                  obj.text = '暂无图片';
                }
              } catch (e) {
                obj.text = '图片数据格式错误';
              }
            } else {
              obj.text = '暂无图片';
            }
          } else if (type === 'signature') {
            if (data[`${id}_sign`]) {
              parrallelImageQueries.push(
                getImage(data[`${id}_sign`], `image-${rowIndex}-${colIndex}`),
              );
              if (imageObject) {
                imageObject[`image-${rowIndex}-${colIndex}`] = data[`${id}_sign`];
              }
              obj.image = `image-${rowIndex}-${colIndex}`;
              const wPx = toPx(cellDisplayWidth(rowIndex, colIndex, tBody));
              const hPx = toPx(cellDisplayHeight(rowIndex, colIndex, tBody));
              obj.fit = [
                wPx * px2pt * fitScale * 0.98,
                hPx * px2pt * fitScale * 0.98,
              ];
            } else obj.text = _text;
          } else if (type === 'signatureDate') {
            // 签名时间字段，渲染为北京时间
            obj.text = formatToBeijingTime(data[`${id}_At`]);
          } else if (type === 'fileId') {
            obj.text = fileId;
          } else if (lowerType === 'checkbox' || lowerType === 'radio') {
            // Already composed as ASCII-marked text
            obj.text = _text;
          } else if (type !== 'formula') {
            // 判断是否为时间类型字段，渲染为北京时间
            if (lowerType.includes('date') || lowerType.includes('time')) {
              obj.text = formatToBeijingTime(_text);
            } else {
              obj.text = insertSoftBreaks(_text || '');
            }
          } else {
            obj.text = insertSoftBreaks(_text || '');
          }
          /**
           * 这里的逻辑是，如果是空行，那么就不显示
           * 暂时实现出来但是不做更新
           */
          // if (obj.text || obj.image) isEmptyRow = false;
          // if (rows > 1) isEmptyRow = false;
          // if (!borderObj.top || !borderObj.left || !borderObj.bottom || !borderObj.right) {
          //   isEmptyRow = false;
          // }
          /**
           * 忽略上面的逻辑，直接显示
           */
          // isEmptyRow = false;
          const fill = bgColor || bgcolor || '#ffffff';
          const txt = textColor || '#000000';
          return {
            ...obj,
            alignment: align,
            noWrap: false,
            margin: [0, 0, 0, 0],
            fillColor: fill,
            fontSize: (Number(fontSize) || 12) * px2pt * fitScale,
            color: txt,
            bold: fontWeight === 'bold',
            colSpan: cols,
            rowSpan: rows,
            verticalAlign: valign,
            border: [
              borderObj.left,
              borderObj.top,
              borderObj.right,
              borderObj.bottom,
            ],
            italics: fontStyle === 'italic',
            decoration: textDecoration === 'underline' ? 'underline' : null,
          };
        });
        // if (isEmptyRow) return null;
        return rowRet;
      })
      .filter((e) => e !== null),
  };
  // helper: create a layout that respects per-cell border flags
  const makeTableLayout = (tbl) => {
    try {
      const rows = (tbl.body || []).length;
      const cols = tbl.body && tbl.body[0] ? tbl.body[0].length : 0;

      const getCell = (r, c) => {
        if (r < 0 || c < 0 || r >= rows) return null;
        const row = tbl.body[r] || [];
        return row[c] || null;
      };

      // Build span-aware start-cell coverage to correctly decide borders around merged cells
      const startCells = [];
      for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
          const cell = getCell(r, c);
          if (cell) {
            const spanR = Number(cell.rowSpan) || 1;
            const spanC = Number(cell.colSpan) || 1;
            // Heuristic: non-start (placeholder) cells often come through with rowSpan === 0
            if (spanR > 0 && spanC > 0) {
              const borders = Array.isArray(cell.border)
                ? cell.border
                : [false, false, false, false];
              startCells.push({
                top: r,
                bottom: r + spanR - 1,
                left: c,
                right: c + spanC - 1,
                bL: !!borders[0],
                bT: !!borders[1],
                bR: !!borders[2],
                bB: !!borders[3],
              });
            }
          }
        }
      }
      // Build quick coverage indices
      const coverRows = Array.from({ length: rows }, () => []);
      const coverCols = Array.from({ length: cols }, () => []);
      startCells.forEach((sc) => {
        for (let rr = sc.top; rr <= sc.bottom; rr += 1) coverRows[rr].push(sc);
        for (let cc = sc.left; cc <= sc.right; cc += 1) coverCols[cc].push(sc);
      });

      const shouldDrawH = (i) => {
        // i: 0..rows; line above row i (or bottom when i==rows)
        if (rows === 0 || cols === 0) return false;
        if (i === 0) {
          if (outline) return true;
          // any start cell in first row with top border
          return (coverRows[0] || []).some((sc) => sc.top === 0 && sc.bT);
        }
        if (i === rows) {
          if (outline) return true;
          // any start cell whose bottom aligns with last row and has bottom border
          return startCells.some((sc) => sc.bottom === rows - 1 && sc.bB);
        }
        // between row i-1 and i: draw if any cell ends at i-1 with bottom border OR
        // any cell starts at i with top border, considering row spans
        const aboveHas = startCells.some((sc) => sc.bottom === i - 1 && sc.bB);
        if (aboveHas) return true;
        const belowHas = startCells.some((sc) => sc.top === i && sc.bT);
        return !!belowHas;
      };

      const shouldDrawV = (j) => {
        // j: 0..cols; line left of column j (or right when j==cols)
        if (rows === 0 || cols === 0) return false;
        if (j === 0) {
          if (outline) return true;
          // any start cell at first column with left border
          return (coverCols[0] || []).some((sc) => sc.left === 0 && sc.bL);
        }
        if (j === cols) {
          if (outline) return true;
          // any start cell whose right aligns with last column and has right border
          return startCells.some((sc) => sc.right === cols - 1 && sc.bR);
        }
        // between column j-1 and j: draw if any cell ends at j-1 with right border OR
        // any cell starts at j with left border, considering col spans across all rows
        for (let r = 0; r < rows; r += 1) {
          const rowCovers = coverRows[r] || [];
          // a cell that ends just before boundary
          if (rowCovers.some((sc) => sc.right === j - 1 && sc.bR)) return true;
          // a cell that starts at boundary with a left border
          if (rowCovers.some((sc) => sc.left === j && sc.bL)) return true;
        }
        return false;
      };

      return {
        hLineWidth: (i) => (shouldDrawH(i) ? gridLineWidth : 0),
        vLineWidth: (i) => (shouldDrawV(i) ? gridLineWidth : 0),
        hLineColor: () => '#000000',
        vLineColor: () => '#000000',
        paddingLeft: () => cellPaddingLeftPt,
        paddingRight: () => cellPaddingRightPt,
        paddingTop: () => cellPaddingTopPt,
        paddingBottom: () => cellPaddingBottomPt,
      };
    } catch (e) {
      // Fallback to thin grid if any error occurs
      return {
        hLineWidth: () => gridLineWidth,
        vLineWidth: () => gridLineWidth,
        hLineColor: () => '#000000',
        vLineColor: () => '#000000',
      };
    }
  };
  /**
   * 计算表格的高度
   * 如果高度超过了一页，那么就手动分页
   */
  const tableContent = tableData.body;
  const tableHeights = tableData.heights; // already scaled
  const pageHeight = availableHeight || 620;
  let tableHeight = 0;
  const tables = [];
  const tempTable = {
    widths: colsWidth,
    heights: [],
    body: [],
    // border: outline ? [true, true, true, true] : [false, false, false, false],
  };
  let highestRowSpan = 1;
  let segmentStartRow = 0;
  let lastRowInSegment = -1;
  tableContent.forEach((row, rowIndex) => {
    if (highestRowSpan > 1) {
      highestRowSpan -= 1;
      const rowHeight = tableHeights[rowIndex] * 1;
      const _highestRowSpan = Math.max(...row.map((e) => e.rowSpan));
      if (_highestRowSpan > 1) console.log('highestRowSpan', _highestRowSpan);
      // compute internal horizontal lines within this single-row add
      const startBoundary = shouldDrawHArr[rowIndex] ? gridLineWidth : 0; // boundary above this row
      const bottomBoundary = shouldDrawHArr[rowIndex + 1] ? gridLineWidth : 0; // boundary below this row
      // For progressive add in a span, only add start boundary if it's the first row in segment or consecutive continuation
      if (tempTable.body.length === 0) {
        tableHeight += startBoundary;
        segmentStartRow = rowIndex;
      } else if (rowIndex === lastRowInSegment + 1) {
        tableHeight += startBoundary; // boundary between previous and this row
      }
      tempTable.body.push(row);
      tempTable.heights.push(rowHeight);
      tableHeight += rowHeight;
      // don't add bottomBoundary yet; will be added when next row is appended or when segment closes
      lastRowInSegment = rowIndex;
    } else {
      const rowHeight = tableHeights[rowIndex] * 1;
      const _highestRowSpan = Math.max(...row.map((e) => e.rowSpan));
      const rowSpanHeight = tableHeights
        .slice(rowIndex, rowIndex + _highestRowSpan)
        .reduce((a, b) => a + b, 0);
      // compute boundary lines for this block [rowIndex .. rowIndex+_highestRowSpan-1]
      let extraLines = 0;
      // boundary above first row in the block (or between previous and this block)
      if (shouldDrawHArr[rowIndex]) extraLines += gridLineWidth;
      // internal boundaries within the block
      for (let i = rowIndex + 1; i < rowIndex + _highestRowSpan; i += 1) {
        if (shouldDrawHArr[i]) extraLines += gridLineWidth;
      }
      // bottom boundary below the block
      if (shouldDrawHArr[rowIndex + _highestRowSpan]) extraLines += gridLineWidth;

      if (tableHeight + rowSpanHeight + extraLines > pageHeight) {
        // before pushing, add bottom boundary for current segment if any
        if (
          lastRowInSegment >= segmentStartRow
          && shouldDrawHArr[lastRowInSegment + 1]
        ) {
          tableHeight += gridLineWidth;
        }
        tables.push(JSON.parse(JSON.stringify(tempTable)));
        tempTable.body = [];
        tempTable.heights = [];
        tableHeight = 0;
        segmentStartRow = rowIndex;
        lastRowInSegment = rowIndex - 1;
      }
      // add boundary above first row of this (possibly new) block
      if (shouldDrawHArr[rowIndex]) tableHeight += gridLineWidth;
      tempTable.body.push(row);
      tempTable.heights.push(rowHeight);
      highestRowSpan = _highestRowSpan;
      tableHeight += rowHeight;
      // add internal boundaries within the block (excluding bottom for now)
      for (let i = rowIndex + 1; i < rowIndex + _highestRowSpan; i += 1) {
        if (shouldDrawHArr[i]) tableHeight += gridLineWidth;
      }
      lastRowInSegment = rowIndex + _highestRowSpan - 1;
    }
  });
  if (tempTable.body.length) tables.push(tempTable);
  const totalBodyLength = tables.reduce((a, b) => a + b.body.length, 0);
  const content = [];
  tables.forEach((table, index) => {
    try {
      const sumHeights = (table.heights || []).reduce(
        (a, b) => a + (Number(b) || 0),
        0,
      );
      console.log(
        `[PDF] pageHeight=${
          pageHeight.toFixed ? pageHeight.toFixed(2) : pageHeight
        }, table[${index}] totalHeights=${
          sumHeights.toFixed ? sumHeights.toFixed(2) : sumHeights
        }`,
      );
    } catch (_) {
      /* ignore */
    }
    content.push({
      columns: [
        { width: '*', text: '' },
        {
          width: 'auto',
          table,
          layout: makeTableLayout(table),
          margin: [leftInset, 0, rightInset, 0],
        },
        { width: '*', text: '' },
      ],
      pageBreak: index > 0 ? 'before' : null,
    });
  });

  // attach selected orientation for callers when 'auto' is used
  content._selectedOrientation = chosenOrientation;

  // attach attachment images info for creating attachment pages
  // Create a clean copy to avoid circular references
  content._attachmentImages = attachmentImages.map((img) => ({
    key: img.key,
    path: img.path,
    fieldId: img.fieldId,
    fieldName: img.fieldName,
    rowIndex: img.rowIndex,
    colIndex: img.colIndex,
    imageIndex: img.imageIndex,
  }));

  if (pageBreakAfter) content.pageBreak = 'after';
  // 分页后table数据
  if (manualPageBreak) {
    return content;
  }
  // 不分页的table数据
  return {
    columns: [
      { width: '*', text: '' },
      { width: 'auto', table: tableData, layout: makeTableLayout(tableData) },
      { width: '*', text: '' },
    ],
    pageSize: 'A4',
  };
}

// Generate attachment pages for images
function generateAttachmentPages(attachmentImages, images) {
  if (!attachmentImages || attachmentImages.length === 0) {
    return [];
  }

  const attachmentPages = [];
  const imagesPerPage = 6; // 每页显示6张图片 (2列3行)

  // Group images by page
  for (let i = 0; i < attachmentImages.length; i += imagesPerPage) {
    const pageImages = attachmentImages.slice(i, i + imagesPerPage);

    const pageContent = [
      {
        text: '附件 - 图片资料',
        style: 'header',
        alignment: 'center',
        margin: [0, 0, 0, 20],
      },
    ];

    // Create image grid (2 columns)
    const imageRows = [];
    for (let j = 0; j < pageImages.length; j += 2) {
      const leftImage = pageImages[j];
      const rightImage = pageImages[j + 1];

      const row = [];

      // Left column
      if (leftImage && images[leftImage.key]) {
        row.push({
          stack: [
            {
              text: `${leftImage.fieldName} (${leftImage.imageIndex + 1})`,
              style: 'imageCaption',
              alignment: 'center',
              margin: [0, 0, 0, 5],
            },
            {
              image: leftImage.key,
              fit: [250, 180],
              alignment: 'center',
              margin: [0, 0, 0, 15],
            },
          ],
          width: '50%',
        });
      } else {
        row.push({ text: '', width: '50%' });
      }

      // Right column
      if (rightImage && images[rightImage.key]) {
        row.push({
          stack: [
            {
              text: `${rightImage.fieldName} (${rightImage.imageIndex + 1})`,
              style: 'imageCaption',
              alignment: 'center',
              margin: [0, 0, 0, 5],
            },
            {
              image: rightImage.key,
              fit: [250, 180],
              alignment: 'center',
              margin: [0, 0, 0, 15],
            },
          ],
          width: '50%',
        });
      } else {
        row.push({ text: '', width: '50%' });
      }

      imageRows.push({ columns: row });
    }

    pageContent.push(...imageRows);

    attachmentPages.push(pageContent);
  }

  return attachmentPages;
}

async function makePreview(
  tBody = [],
  orientation = 'portrait',
  outline = false,
  data = {},
) {
  const images = {};
  const parrallelImageQueries = [];
  const content = generateDocContent(
    tBody,
    data,
    parrallelImageQueries,
    '',
    true,
    null,
    true,
    outline,
    { orientation, pageMargins: [10, 20, 10, 10] },
  );
  const res = await Promise.all(parrallelImageQueries);
  res.forEach((item) => {
    if (item.data) images[item.key] = item.data;
  });

  // Generate attachment pages for imageUpload fields
  const attachmentPages = generateAttachmentPages(
    content._attachmentImages,
    images,
  );

  const finalContent = [...content];
  if (attachmentPages.length > 0) {
    finalContent.push({ text: '', pageBreak: 'after' });
    finalContent.push(...attachmentPages);
  }

  const docDefinition = {
    alignment: 'center',
    pageSize: 'A4',
    pageOrientation:
      orientation === 'auto' && content && content._selectedOrientation
        ? content._selectedOrientation
        : orientation,
    defaultStyle: {
      font: 'pingfang',
    },
    pageMargins: [10, 20, 10, 10],
    content: finalContent,
    styles: {
      header: {
        fontSize: 16,
        bold: true,
        font: 'pingfang',
      },
      imageCaption: {
        fontSize: 12,
        font: 'pingfang',
      },
    },
  };
  docDefinition.images = images;
  const pdf = pdfMake.createPdf(docDefinition);
  const pdfDoc = await pdf.getBuffer();
  const publicPath = path.join(__dirname, '../../../../public');
  const tempPath = path.join(publicPath, 'tmp');
  if (!fs.existsSync(tempPath)) fs.mkdirSync(tempPath);
  const uniqueFilename = `${Date.now()}-preview.pdf`;
  fs.writeFileSync(path.join(tempPath, uniqueFilename), pdfDoc);
  return `tmp/${uniqueFilename}`;
}

async function makePDF(
  tBody = [],
  data = {},
  {
    orientation = 'portrait',
    filename = 'output',
    version = 1,
    task = '',
    fileId,
  } = {},
) {
  if (tBody.length === 0) return;
  const images = {};
  const parrallelImageQueries = [];
  const content = generateDocContent(
    tBody,
    data,
    parrallelImageQueries,
    fileId,
    false,
    null,
    true,
    false,
    { orientation, pageMargins: [10, 20, 10, 10] },
  );
  const res = await Promise.all(parrallelImageQueries);
  res.forEach((item) => {
    if (item.data) images[item.key] = item.data;
  });

  // Generate attachment pages for imageUpload fields
  const attachmentPages = generateAttachmentPages(
    content._attachmentImages,
    images,
  );

  // Deep clean function to remove circular references
  const cleanObject = (obj, visited = new WeakSet()) => {
    if (obj === null || typeof obj !== 'object') {
      return obj;
    }

    if (visited.has(obj)) {
      return {}; // Return empty object for circular reference
    }

    visited.add(obj);

    if (Array.isArray(obj)) {
      return obj.map((item) => cleanObject(item, visited));
    }

    const cleaned = {};
    for (const key in obj) {
      if (key === '_attachmentImages' || key === '_selectedOrientation') {
        // Skip these properties to avoid circular reference
      } else if (Object.prototype.hasOwnProperty.call(obj, key)) {
        cleaned[key] = cleanObject(obj[key], visited);
      }
    }

    return cleaned;
  };

  // Clean the content to remove circular references
  const cleanedContent = cleanObject(content);

  // Clean attachment pages as well
  const cleanedAttachmentPages = attachmentPages.map((page) => cleanObject(page));

  // Combine main content with attachment pages
  const finalContent = Array.isArray(cleanedContent)
    ? [...cleanedContent]
    : [cleanedContent];
  if (cleanedAttachmentPages.length > 0) {
    finalContent.push(...cleanedAttachmentPages);
  }

  const docDefinition = {
    pageSize: 'A4',
    pageOrientation:
      orientation === 'auto' && content && content._selectedOrientation
        ? content._selectedOrientation
        : orientation || 'portrait',
    pageMargins: [10, 20, 10, 10],
    defaultStyle: {
      font: 'pingfang',
    },
    content: finalContent,
    styles: {
      header: {
        fontSize: 16,
        bold: true,
        font: 'pingfang',
      },
      imageCaption: {
        fontSize: 12,
        font: 'pingfang',
      },
    },
  };
  docDefinition.images = images;
  try {
    const pdf = pdfMake.createPdf(docDefinition);
    const pdfDoc = await pdf.getBuffer();
    const tempPath = path.join(__dirname, '../../../../.temp');
    const publicPath = path.join(__dirname, '../../../../public');
    let dirPath = path.join(publicPath, 'pdf');
    if (!fs.existsSync(dirPath)) fs.mkdirSync(dirPath);
    dirPath = path.join(dirPath, task);
    if (!fs.existsSync(dirPath)) fs.mkdirSync(dirPath);
    // // cos upload
    // // replace slashes in filename
    // const uniqueFilename = `${Date.now()}-${filename.replace(/[/\\?%*:|"<>]/g, '-')}.pdf`;
    // fs.writeFileSync(path.join(tempPath, uniqueFilename), pdfDoc);
    // console.log(`PDF file created: ${filename}`);
    // const cosFileKey = `pdf/${task}/${filename}.v${version}.pdf`;
    // await cosService.upload({
    //   key: cosFileKey,
    //   filePath: path.join(tempPath, uniqueFilename),
    // }, '');
    // return cosFileKey;
    // local file
    const localFileKey = encodeURIComponent(`${filename}.v${version}.pdf`);
    fs.writeFileSync(path.join(dirPath, localFileKey), pdfDoc);
    console.log(`PDF file created: ${path.join(dirPath, localFileKey)}`);
    return `pdf/${task}/${localFileKey}`;
  } catch (error) {
    console.log(error);
  }
}

module.exports = {
  generateDocContent,
  makePDF,
  makePreview,
};
