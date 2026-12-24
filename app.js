//---------------------------------------------------------------------
//
// QR Code Generator for JavaScript
//
// Copyright (c) 2009 Kazuhiko Arase
//
// URL: http://www.d-project.com/
//
// Licensed under the MIT license:
//  http://www.opensource.org/licenses/mit-license.php
//
// The word 'QR Code' is registered trademark of
// DENSO WAVE INCORPORATED
//  http://www.denso-wave.com/qrcode/faqpatent-e.html
//
//---------------------------------------------------------------------

var qrcode = function() {

  //---------------------------------------------------------------------
  // qrcode
  //---------------------------------------------------------------------

  /**
   * qrcode
   * @param typeNumber 1 to 40
   * @param errorCorrectionLevel 'L','M','Q','H'
   */
  var qrcode = function(typeNumber, errorCorrectionLevel) {

    var PAD0 = 0xEC;
    var PAD1 = 0x11;

    var _typeNumber = typeNumber;
    var _errorCorrectionLevel = QRErrorCorrectionLevel[errorCorrectionLevel];
    var _modules = null;
    var _moduleCount = 0;
    var _dataCache = null;
    var _dataList = [];

    var _this = {};

    var makeImpl = function(test, maskPattern) {

      _moduleCount = _typeNumber * 4 + 17;
      _modules = function(moduleCount) {
        var modules = new Array(moduleCount);
        for (var row = 0; row < moduleCount; row += 1) {
          modules[row] = new Array(moduleCount);
          for (var col = 0; col < moduleCount; col += 1) {
            modules[row][col] = null;
          }
        }
        return modules;
      }(_moduleCount);

      setupPositionProbePattern(0, 0);
      setupPositionProbePattern(_moduleCount - 7, 0);
      setupPositionProbePattern(0, _moduleCount - 7);
      setupPositionAdjustPattern();
      setupTimingPattern();
      setupTypeInfo(test, maskPattern);

      if (_typeNumber >= 7) {
        setupTypeNumber(test);
      }

      if (_dataCache == null) {
        _dataCache = createData(_typeNumber, _errorCorrectionLevel, _dataList);
      }

      mapData(_dataCache, maskPattern);
    };

    var setupPositionProbePattern = function(row, col) {

      for (var r = -1; r <= 7; r += 1) {

        if (row + r <= -1 || _moduleCount <= row + r) continue;

        for (var c = -1; c <= 7; c += 1) {

          if (col + c <= -1 || _moduleCount <= col + c) continue;

          if ( (0 <= r && r <= 6 && (c == 0 || c == 6) )
              || (0 <= c && c <= 6 && (r == 0 || r == 6) )
              || (2 <= r && r <= 4 && 2 <= c && c <= 4) ) {
            _modules[row + r][col + c] = true;
          } else {
            _modules[row + r][col + c] = false;
          }
        }
      }
    };

    var getBestMaskPattern = function() {

      var minLostPoint = 0;
      var pattern = 0;

      for (var i = 0; i < 8; i += 1) {

        makeImpl(true, i);

        var lostPoint = QRUtil.getLostPoint(_this);

        if (i == 0 || minLostPoint > lostPoint) {
          minLostPoint = lostPoint;
          pattern = i;
        }
      }

      return pattern;
    };

    var setupTimingPattern = function() {

      for (var r = 8; r < _moduleCount - 8; r += 1) {
        if (_modules[r][6] != null) {
          continue;
        }
        _modules[r][6] = (r % 2 == 0);
      }

      for (var c = 8; c < _moduleCount - 8; c += 1) {
        if (_modules[6][c] != null) {
          continue;
        }
        _modules[6][c] = (c % 2 == 0);
      }
    };

    var setupPositionAdjustPattern = function() {

      var pos = QRUtil.getPatternPosition(_typeNumber);

      for (var i = 0; i < pos.length; i += 1) {

        for (var j = 0; j < pos.length; j += 1) {

          var row = pos[i];
          var col = pos[j];

          if (_modules[row][col] != null) {
            continue;
          }

          for (var r = -2; r <= 2; r += 1) {

            for (var c = -2; c <= 2; c += 1) {

              if (r == -2 || r == 2 || c == -2 || c == 2
                  || (r == 0 && c == 0) ) {
                _modules[row + r][col + c] = true;
              } else {
                _modules[row + r][col + c] = false;
              }
            }
          }
        }
      }
    };

    var setupTypeNumber = function(test) {

      var bits = QRUtil.getBCHTypeNumber(_typeNumber);

      for (var i = 0; i < 18; i += 1) {
        var mod = (!test && ( (bits >> i) & 1) == 1);
        _modules[Math.floor(i / 3)][i % 3 + _moduleCount - 8 - 3] = mod;
      }

      for (var i = 0; i < 18; i += 1) {
        var mod = (!test && ( (bits >> i) & 1) == 1);
        _modules[i % 3 + _moduleCount - 8 - 3][Math.floor(i / 3)] = mod;
      }
    };

    var setupTypeInfo = function(test, maskPattern) {

      var data = (_errorCorrectionLevel << 3) | maskPattern;
      var bits = QRUtil.getBCHTypeInfo(data);

      // vertical
      for (var i = 0; i < 15; i += 1) {

        var mod = (!test && ( (bits >> i) & 1) == 1);

        if (i < 6) {
          _modules[i][8] = mod;
        } else if (i < 8) {
          _modules[i + 1][8] = mod;
        } else {
          _modules[_moduleCount - 15 + i][8] = mod;
        }
      }

      // horizontal
      for (var i = 0; i < 15; i += 1) {

        var mod = (!test && ( (bits >> i) & 1) == 1);

        if (i < 8) {
          _modules[8][_moduleCount - i - 1] = mod;
        } else if (i < 9) {
          _modules[8][15 - i - 1 + 1] = mod;
        } else {
          _modules[8][15 - i - 1] = mod;
        }
      }

      // fixed module
      _modules[_moduleCount - 8][8] = (!test);
    };

    var mapData = function(data, maskPattern) {

      var inc = -1;
      var row = _moduleCount - 1;
      var bitIndex = 7;
      var byteIndex = 0;
      var maskFunc = QRUtil.getMaskFunction(maskPattern);

      for (var col = _moduleCount - 1; col > 0; col -= 2) {

        if (col == 6) col -= 1;

        while (true) {

          for (var c = 0; c < 2; c += 1) {

            if (_modules[row][col - c] == null) {

              var dark = false;

              if (byteIndex < data.length) {
                dark = ( ( (data[byteIndex] >>> bitIndex) & 1) == 1);
              }

              var mask = maskFunc(row, col - c);

              if (mask) {
                dark = !dark;
              }

              _modules[row][col - c] = dark;
              bitIndex -= 1;

              if (bitIndex == -1) {
                byteIndex += 1;
                bitIndex = 7;
              }
            }
          }

          row += inc;

          if (row < 0 || _moduleCount <= row) {
            row -= inc;
            inc = -inc;
            break;
          }
        }
      }
    };

    var createBytes = function(buffer, rsBlocks) {

      var offset = 0;

      var maxDcCount = 0;
      var maxEcCount = 0;

      var dcdata = new Array(rsBlocks.length);
      var ecdata = new Array(rsBlocks.length);

      for (var r = 0; r < rsBlocks.length; r += 1) {

        var dcCount = rsBlocks[r].dataCount;
        var ecCount = rsBlocks[r].totalCount - dcCount;

        maxDcCount = Math.max(maxDcCount, dcCount);
        maxEcCount = Math.max(maxEcCount, ecCount);

        dcdata[r] = new Array(dcCount);

        for (var i = 0; i < dcdata[r].length; i += 1) {
          dcdata[r][i] = 0xff & buffer.getBuffer()[i + offset];
        }
        offset += dcCount;

        var rsPoly = QRUtil.getErrorCorrectPolynomial(ecCount);
        var rawPoly = qrPolynomial(dcdata[r], rsPoly.getLength() - 1);

        var modPoly = rawPoly.mod(rsPoly);
        ecdata[r] = new Array(rsPoly.getLength() - 1);
        for (var i = 0; i < ecdata[r].length; i += 1) {
          var modIndex = i + modPoly.getLength() - ecdata[r].length;
          ecdata[r][i] = (modIndex >= 0)? modPoly.getAt(modIndex) : 0;
        }
      }

      var totalCodeCount = 0;
      for (var i = 0; i < rsBlocks.length; i += 1) {
        totalCodeCount += rsBlocks[i].totalCount;
      }

      var data = new Array(totalCodeCount);
      var index = 0;

      for (var i = 0; i < maxDcCount; i += 1) {
        for (var r = 0; r < rsBlocks.length; r += 1) {
          if (i < dcdata[r].length) {
            data[index] = dcdata[r][i];
            index += 1;
          }
        }
      }

      for (var i = 0; i < maxEcCount; i += 1) {
        for (var r = 0; r < rsBlocks.length; r += 1) {
          if (i < ecdata[r].length) {
            data[index] = ecdata[r][i];
            index += 1;
          }
        }
      }

      return data;
    };

    var createData = function(typeNumber, errorCorrectionLevel, dataList) {

      var rsBlocks = QRRSBlock.getRSBlocks(typeNumber, errorCorrectionLevel);

      var buffer = qrBitBuffer();

      for (var i = 0; i < dataList.length; i += 1) {
        var data = dataList[i];
        buffer.put(data.getMode(), 4);
        buffer.put(data.getLength(), QRUtil.getLengthInBits(data.getMode(), typeNumber) );
        data.write(buffer);
      }

      // calc num max data.
      var totalDataCount = 0;
      for (var i = 0; i < rsBlocks.length; i += 1) {
        totalDataCount += rsBlocks[i].dataCount;
      }

      if (buffer.getLengthInBits() > totalDataCount * 8) {
        throw 'code length overflow. ('
          + buffer.getLengthInBits()
          + '>'
          + totalDataCount * 8
          + ')';
      }

      // end code
      if (buffer.getLengthInBits() + 4 <= totalDataCount * 8) {
        buffer.put(0, 4);
      }

      // padding
      while (buffer.getLengthInBits() % 8 != 0) {
        buffer.putBit(false);
      }

      // padding
      while (true) {

        if (buffer.getLengthInBits() >= totalDataCount * 8) {
          break;
        }
        buffer.put(PAD0, 8);

        if (buffer.getLengthInBits() >= totalDataCount * 8) {
          break;
        }
        buffer.put(PAD1, 8);
      }

      return createBytes(buffer, rsBlocks);
    };

    _this.addData = function(data, mode) {

      mode = mode || 'Byte';

      var newData = null;

      switch(mode) {
      case 'Numeric' :
        newData = qrNumber(data);
        break;
      case 'Alphanumeric' :
        newData = qrAlphaNum(data);
        break;
      case 'Byte' :
        newData = qr8BitByte(data);
        break;
      case 'Kanji' :
        newData = qrKanji(data);
        break;
      default :
        throw 'mode:' + mode;
      }

      _dataList.push(newData);
      _dataCache = null;
    };

    _this.isDark = function(row, col) {
      if (row < 0 || _moduleCount <= row || col < 0 || _moduleCount <= col) {
        throw row + ',' + col;
      }
      return _modules[row][col];
    };

    _this.getModuleCount = function() {
      return _moduleCount;
    };

    _this.make = function() {
      if (_typeNumber < 1) {
        var typeNumber = 1;

        for (; typeNumber < 40; typeNumber++) {
          var rsBlocks = QRRSBlock.getRSBlocks(typeNumber, _errorCorrectionLevel);
          var buffer = qrBitBuffer();

          for (var i = 0; i < _dataList.length; i++) {
            var data = _dataList[i];
            buffer.put(data.getMode(), 4);
            buffer.put(data.getLength(), QRUtil.getLengthInBits(data.getMode(), typeNumber) );
            data.write(buffer);
          }

          var totalDataCount = 0;
          for (var i = 0; i < rsBlocks.length; i++) {
            totalDataCount += rsBlocks[i].dataCount;
          }

          if (buffer.getLengthInBits() <= totalDataCount * 8) {
            break;
          }
        }

        _typeNumber = typeNumber;
      }

      makeImpl(false, getBestMaskPattern() );
    };

    _this.createTableTag = function(cellSize, margin) {

      cellSize = cellSize || 2;
      margin = (typeof margin == 'undefined')? cellSize * 4 : margin;

      var qrHtml = '';

      qrHtml += '<table style="';
      qrHtml += ' border-width: 0px; border-style: none;';
      qrHtml += ' border-collapse: collapse;';
      qrHtml += ' padding: 0px; margin: ' + margin + 'px;';
      qrHtml += '">';
      qrHtml += '<tbody>';

      for (var r = 0; r < _this.getModuleCount(); r += 1) {

        qrHtml += '<tr>';

        for (var c = 0; c < _this.getModuleCount(); c += 1) {
          qrHtml += '<td style="';
          qrHtml += ' border-width: 0px; border-style: none;';
          qrHtml += ' border-collapse: collapse;';
          qrHtml += ' padding: 0px; margin: 0px;';
          qrHtml += ' width: ' + cellSize + 'px;';
          qrHtml += ' height: ' + cellSize + 'px;';
          qrHtml += ' background-color: ';
          qrHtml += _this.isDark(r, c)? '#000000' : '#ffffff';
          qrHtml += ';';
          qrHtml += '"/>';
        }

        qrHtml += '</tr>';
      }

      qrHtml += '</tbody>';
      qrHtml += '</table>';

      return qrHtml;
    };

    _this.createSvgTag = function(cellSize, margin, alt, title) {

      var opts = {};
      if (typeof arguments[0] == 'object') {
        // Called by options.
        opts = arguments[0];
        // overwrite cellSize and margin.
        cellSize = opts.cellSize;
        margin = opts.margin;
        alt = opts.alt;
        title = opts.title;
      }

      cellSize = cellSize || 2;
      margin = (typeof margin == 'undefined')? cellSize * 4 : margin;

      // Compose alt property surrogate
      alt = (typeof alt === 'string') ? {text: alt} : alt || {};
      alt.text = alt.text || null;
      alt.id = (alt.text) ? alt.id || 'qrcode-description' : null;

      // Compose title property surrogate
      title = (typeof title === 'string') ? {text: title} : title || {};
      title.text = title.text || null;
      title.id = (title.text) ? title.id || 'qrcode-title' : null;

      var size = _this.getModuleCount() * cellSize + margin * 2;
      var c, mc, r, mr, qrSvg='', rect;

      rect = 'l' + cellSize + ',0 0,' + cellSize +
        ' -' + cellSize + ',0 0,-' + cellSize + 'z ';

      qrSvg += '<svg version="1.1" xmlns="http://www.w3.org/2000/svg"';
      qrSvg += !opts.scalable ? ' width="' + size + 'px" height="' + size + 'px"' : '';
      qrSvg += ' viewBox="0 0 ' + size + ' ' + size + '" ';
      qrSvg += ' preserveAspectRatio="xMinYMin meet"';
      qrSvg += (title.text || alt.text) ? ' role="img" aria-labelledby="' +
          escapeXml([title.id, alt.id].join(' ').trim() ) + '"' : '';
      qrSvg += '>';
      qrSvg += (title.text) ? '<title id="' + escapeXml(title.id) + '">' +
          escapeXml(title.text) + '</title>' : '';
      qrSvg += (alt.text) ? '<description id="' + escapeXml(alt.id) + '">' +
          escapeXml(alt.text) + '</description>' : '';
      qrSvg += '<rect width="100%" height="100%" fill="white" cx="0" cy="0"/>';
      qrSvg += '<path d="';

      for (r = 0; r < _this.getModuleCount(); r += 1) {
        mr = r * cellSize + margin;
        for (c = 0; c < _this.getModuleCount(); c += 1) {
          if (_this.isDark(r, c) ) {
            mc = c*cellSize+margin;
            qrSvg += 'M' + mc + ',' + mr + rect;
          }
        }
      }

      qrSvg += '" stroke="transparent" fill="black"/>';
      qrSvg += '</svg>';

      return qrSvg;
    };

    _this.createDataURL = function(cellSize, margin) {

      cellSize = cellSize || 2;
      margin = (typeof margin == 'undefined')? cellSize * 4 : margin;

      var size = _this.getModuleCount() * cellSize + margin * 2;
      var min = margin;
      var max = size - margin;

      return createDataURL(size, size, function(x, y) {
        if (min <= x && x < max && min <= y && y < max) {
          var c = Math.floor( (x - min) / cellSize);
          var r = Math.floor( (y - min) / cellSize);
          return _this.isDark(r, c)? 0 : 1;
        } else {
          return 1;
        }
      } );
    };

    _this.createImgTag = function(cellSize, margin, alt) {

      cellSize = cellSize || 2;
      margin = (typeof margin == 'undefined')? cellSize * 4 : margin;

      var size = _this.getModuleCount() * cellSize + margin * 2;

      var img = '';
      img += '<img';
      img += '\u0020src="';
      img += _this.createDataURL(cellSize, margin);
      img += '"';
      img += '\u0020width="';
      img += size;
      img += '"';
      img += '\u0020height="';
      img += size;
      img += '"';
      if (alt) {
        img += '\u0020alt="';
        img += escapeXml(alt);
        img += '"';
      }
      img += '/>';

      return img;
    };

    var escapeXml = function(s) {
      var escaped = '';
      for (var i = 0; i < s.length; i += 1) {
        var c = s.charAt(i);
        switch(c) {
        case '<': escaped += '&lt;'; break;
        case '>': escaped += '&gt;'; break;
        case '&': escaped += '&amp;'; break;
        case '"': escaped += '&quot;'; break;
        default : escaped += c; break;
        }
      }
      return escaped;
    };

    var _createHalfASCII = function(margin) {
      var cellSize = 1;
      margin = (typeof margin == 'undefined')? cellSize * 2 : margin;

      var size = _this.getModuleCount() * cellSize + margin * 2;
      var min = margin;
      var max = size - margin;

      var y, x, r1, r2, p;

      var blocks = {
        '██': '█',
        '█ ': '▀',
        ' █': '▄',
        '  ': ' '
      };

      var blocksLastLineNoMargin = {
        '██': '▀',
        '█ ': '▀',
        ' █': ' ',
        '  ': ' '
      };

      var ascii = '';
      for (y = 0; y < size; y += 2) {
        r1 = Math.floor((y - min) / cellSize);
        r2 = Math.floor((y + 1 - min) / cellSize);
        for (x = 0; x < size; x += 1) {
          p = '█';

          if (min <= x && x < max && min <= y && y < max && _this.isDark(r1, Math.floor((x - min) / cellSize))) {
            p = ' ';
          }

          if (min <= x && x < max && min <= y+1 && y+1 < max && _this.isDark(r2, Math.floor((x - min) / cellSize))) {
            p += ' ';
          }
          else {
            p += '█';
          }

          // Output 2 characters per pixel, to create full square. 1 character per pixels gives only half width of square.
          ascii += (margin < 1 && y+1 >= max) ? blocksLastLineNoMargin[p] : blocks[p];
        }

        ascii += '\n';
      }

      if (size % 2 && margin > 0) {
        return ascii.substring(0, ascii.length - size - 1) + Array(size+1).join('▀');
      }

      return ascii.substring(0, ascii.length-1);
    };

    _this.createASCII = function(cellSize, margin) {
      cellSize = cellSize || 1;

      if (cellSize < 2) {
        return _createHalfASCII(margin);
      }

      cellSize -= 1;
      margin = (typeof margin == 'undefined')? cellSize * 2 : margin;

      var size = _this.getModuleCount() * cellSize + margin * 2;
      var min = margin;
      var max = size - margin;

      var y, x, r, p;

      var white = Array(cellSize+1).join('██');
      var black = Array(cellSize+1).join('  ');

      var ascii = '';
      var line = '';
      for (y = 0; y < size; y += 1) {
        r = Math.floor( (y - min) / cellSize);
        line = '';
        for (x = 0; x < size; x += 1) {
          p = 1;

          if (min <= x && x < max && min <= y && y < max && _this.isDark(r, Math.floor((x - min) / cellSize))) {
            p = 0;
          }

          // Output 2 characters per pixel, to create full square. 1 character per pixels gives only half width of square.
          line += p ? white : black;
        }

        for (r = 0; r < cellSize; r += 1) {
          ascii += line + '\n';
        }
      }

      return ascii.substring(0, ascii.length-1);
    };

    _this.renderTo2dContext = function(context, cellSize) {
      cellSize = cellSize || 2;
      var length = _this.getModuleCount();
      for (var row = 0; row < length; row++) {
        for (var col = 0; col < length; col++) {
          context.fillStyle = _this.isDark(row, col) ? 'black' : 'white';
          context.fillRect(col * cellSize, row * cellSize, cellSize, cellSize);
        }
      }
    }

    return _this;
  };

  //---------------------------------------------------------------------
  // qrcode.stringToBytes
  //---------------------------------------------------------------------

  qrcode.stringToBytesFuncs = {
    'default' : function(s) {
      var bytes = [];
      for (var i = 0; i < s.length; i += 1) {
        var c = s.charCodeAt(i);
        bytes.push(c & 0xff);
      }
      return bytes;
    }
  };

  qrcode.stringToBytes = qrcode.stringToBytesFuncs['default'];

  //---------------------------------------------------------------------
  // qrcode.createStringToBytes
  //---------------------------------------------------------------------

  /**
   * @param unicodeData base64 string of byte array.
   * [16bit Unicode],[16bit Bytes], ...
   * @param numChars
   */
  qrcode.createStringToBytes = function(unicodeData, numChars) {

    // create conversion map.

    var unicodeMap = function() {

      var bin = base64DecodeInputStream(unicodeData);
      var read = function() {
        var b = bin.read();
        if (b == -1) throw 'eof';
        return b;
      };

      var count = 0;
      var unicodeMap = {};
      while (true) {
        var b0 = bin.read();
        if (b0 == -1) break;
        var b1 = read();
        var b2 = read();
        var b3 = read();
        var k = String.fromCharCode( (b0 << 8) | b1);
        var v = (b2 << 8) | b3;
        unicodeMap[k] = v;
        count += 1;
      }
      if (count != numChars) {
        throw count + ' != ' + numChars;
      }

      return unicodeMap;
    }();

    var unknownChar = '?'.charCodeAt(0);

    return function(s) {
      var bytes = [];
      for (var i = 0; i < s.length; i += 1) {
        var c = s.charCodeAt(i);
        if (c < 128) {
          bytes.push(c);
        } else {
          var b = unicodeMap[s.charAt(i)];
          if (typeof b == 'number') {
            if ( (b & 0xff) == b) {
              // 1byte
              bytes.push(b);
            } else {
              // 2bytes
              bytes.push(b >>> 8);
              bytes.push(b & 0xff);
            }
          } else {
            bytes.push(unknownChar);
          }
        }
      }
      return bytes;
    };
  };

  //---------------------------------------------------------------------
  // QRMode
  //---------------------------------------------------------------------

  var QRMode = {
    MODE_NUMBER :    1 << 0,
    MODE_ALPHA_NUM : 1 << 1,
    MODE_8BIT_BYTE : 1 << 2,
    MODE_KANJI :     1 << 3
  };

  //---------------------------------------------------------------------
  // QRErrorCorrectionLevel
  //---------------------------------------------------------------------

  var QRErrorCorrectionLevel = {
    L : 1,
    M : 0,
    Q : 3,
    H : 2
  };

  //---------------------------------------------------------------------
  // QRMaskPattern
  //---------------------------------------------------------------------

  var QRMaskPattern = {
    PATTERN000 : 0,
    PATTERN001 : 1,
    PATTERN010 : 2,
    PATTERN011 : 3,
    PATTERN100 : 4,
    PATTERN101 : 5,
    PATTERN110 : 6,
    PATTERN111 : 7
  };

  //---------------------------------------------------------------------
  // QRUtil
  //---------------------------------------------------------------------

  var QRUtil = function() {

    var PATTERN_POSITION_TABLE = [
      [],
      [6, 18],
      [6, 22],
      [6, 26],
      [6, 30],
      [6, 34],
      [6, 22, 38],
      [6, 24, 42],
      [6, 26, 46],
      [6, 28, 50],
      [6, 30, 54],
      [6, 32, 58],
      [6, 34, 62],
      [6, 26, 46, 66],
      [6, 26, 48, 70],
      [6, 26, 50, 74],
      [6, 30, 54, 78],
      [6, 30, 56, 82],
      [6, 30, 58, 86],
      [6, 34, 62, 90],
      [6, 28, 50, 72, 94],
      [6, 26, 50, 74, 98],
      [6, 30, 54, 78, 102],
      [6, 28, 54, 80, 106],
      [6, 32, 58, 84, 110],
      [6, 30, 58, 86, 114],
      [6, 34, 62, 90, 118],
      [6, 26, 50, 74, 98, 122],
      [6, 30, 54, 78, 102, 126],
      [6, 26, 52, 78, 104, 130],
      [6, 30, 56, 82, 108, 134],
      [6, 34, 60, 86, 112, 138],
      [6, 30, 58, 86, 114, 142],
      [6, 34, 62, 90, 118, 146],
      [6, 30, 54, 78, 102, 126, 150],
      [6, 24, 50, 76, 102, 128, 154],
      [6, 28, 54, 80, 106, 132, 158],
      [6, 32, 58, 84, 110, 136, 162],
      [6, 26, 54, 82, 110, 138, 166],
      [6, 30, 58, 86, 114, 142, 170]
    ];
    var G15 = (1 << 10) | (1 << 8) | (1 << 5) | (1 << 4) | (1 << 2) | (1 << 1) | (1 << 0);
    var G18 = (1 << 12) | (1 << 11) | (1 << 10) | (1 << 9) | (1 << 8) | (1 << 5) | (1 << 2) | (1 << 0);
    var G15_MASK = (1 << 14) | (1 << 12) | (1 << 10) | (1 << 4) | (1 << 1);

    var _this = {};

    var getBCHDigit = function(data) {
      var digit = 0;
      while (data != 0) {
        digit += 1;
        data >>>= 1;
      }
      return digit;
    };

    _this.getBCHTypeInfo = function(data) {
      var d = data << 10;
      while (getBCHDigit(d) - getBCHDigit(G15) >= 0) {
        d ^= (G15 << (getBCHDigit(d) - getBCHDigit(G15) ) );
      }
      return ( (data << 10) | d) ^ G15_MASK;
    };

    _this.getBCHTypeNumber = function(data) {
      var d = data << 12;
      while (getBCHDigit(d) - getBCHDigit(G18) >= 0) {
        d ^= (G18 << (getBCHDigit(d) - getBCHDigit(G18) ) );
      }
      return (data << 12) | d;
    };

    _this.getPatternPosition = function(typeNumber) {
      return PATTERN_POSITION_TABLE[typeNumber - 1];
    };

    _this.getMaskFunction = function(maskPattern) {

      switch (maskPattern) {

      case QRMaskPattern.PATTERN000 :
        return function(i, j) { return (i + j) % 2 == 0; };
      case QRMaskPattern.PATTERN001 :
        return function(i, j) { return i % 2 == 0; };
      case QRMaskPattern.PATTERN010 :
        return function(i, j) { return j % 3 == 0; };
      case QRMaskPattern.PATTERN011 :
        return function(i, j) { return (i + j) % 3 == 0; };
      case QRMaskPattern.PATTERN100 :
        return function(i, j) { return (Math.floor(i / 2) + Math.floor(j / 3) ) % 2 == 0; };
      case QRMaskPattern.PATTERN101 :
        return function(i, j) { return (i * j) % 2 + (i * j) % 3 == 0; };
      case QRMaskPattern.PATTERN110 :
        return function(i, j) { return ( (i * j) % 2 + (i * j) % 3) % 2 == 0; };
      case QRMaskPattern.PATTERN111 :
        return function(i, j) { return ( (i * j) % 3 + (i + j) % 2) % 2 == 0; };

      default :
        throw 'bad maskPattern:' + maskPattern;
      }
    };

    _this.getErrorCorrectPolynomial = function(errorCorrectLength) {
      var a = qrPolynomial([1], 0);
      for (var i = 0; i < errorCorrectLength; i += 1) {
        a = a.multiply(qrPolynomial([1, QRMath.gexp(i)], 0) );
      }
      return a;
    };

    _this.getLengthInBits = function(mode, type) {

      if (1 <= type && type < 10) {

        // 1 - 9

        switch(mode) {
        case QRMode.MODE_NUMBER    : return 10;
        case QRMode.MODE_ALPHA_NUM : return 9;
        case QRMode.MODE_8BIT_BYTE : return 8;
        case QRMode.MODE_KANJI     : return 8;
        default :
          throw 'mode:' + mode;
        }

      } else if (type < 27) {

        // 10 - 26

        switch(mode) {
        case QRMode.MODE_NUMBER    : return 12;
        case QRMode.MODE_ALPHA_NUM : return 11;
        case QRMode.MODE_8BIT_BYTE : return 16;
        case QRMode.MODE_KANJI     : return 10;
        default :
          throw 'mode:' + mode;
        }

      } else if (type < 41) {

        // 27 - 40

        switch(mode) {
        case QRMode.MODE_NUMBER    : return 14;
        case QRMode.MODE_ALPHA_NUM : return 13;
        case QRMode.MODE_8BIT_BYTE : return 16;
        case QRMode.MODE_KANJI     : return 12;
        default :
          throw 'mode:' + mode;
        }

      } else {
        throw 'type:' + type;
      }
    };

    _this.getLostPoint = function(qrcode) {

      var moduleCount = qrcode.getModuleCount();

      var lostPoint = 0;

      // LEVEL1

      for (var row = 0; row < moduleCount; row += 1) {
        for (var col = 0; col < moduleCount; col += 1) {

          var sameCount = 0;
          var dark = qrcode.isDark(row, col);

          for (var r = -1; r <= 1; r += 1) {

            if (row + r < 0 || moduleCount <= row + r) {
              continue;
            }

            for (var c = -1; c <= 1; c += 1) {

              if (col + c < 0 || moduleCount <= col + c) {
                continue;
              }

              if (r == 0 && c == 0) {
                continue;
              }

              if (dark == qrcode.isDark(row + r, col + c) ) {
                sameCount += 1;
              }
            }
          }

          if (sameCount > 5) {
            lostPoint += (3 + sameCount - 5);
          }
        }
      };

      // LEVEL2

      for (var row = 0; row < moduleCount - 1; row += 1) {
        for (var col = 0; col < moduleCount - 1; col += 1) {
          var count = 0;
          if (qrcode.isDark(row, col) ) count += 1;
          if (qrcode.isDark(row + 1, col) ) count += 1;
          if (qrcode.isDark(row, col + 1) ) count += 1;
          if (qrcode.isDark(row + 1, col + 1) ) count += 1;
          if (count == 0 || count == 4) {
            lostPoint += 3;
          }
        }
      }

      // LEVEL3

      for (var row = 0; row < moduleCount; row += 1) {
        for (var col = 0; col < moduleCount - 6; col += 1) {
          if (qrcode.isDark(row, col)
              && !qrcode.isDark(row, col + 1)
              &&  qrcode.isDark(row, col + 2)
              &&  qrcode.isDark(row, col + 3)
              &&  qrcode.isDark(row, col + 4)
              && !qrcode.isDark(row, col + 5)
              &&  qrcode.isDark(row, col + 6) ) {
            lostPoint += 40;
          }
        }
      }

      for (var col = 0; col < moduleCount; col += 1) {
        for (var row = 0; row < moduleCount - 6; row += 1) {
          if (qrcode.isDark(row, col)
              && !qrcode.isDark(row + 1, col)
              &&  qrcode.isDark(row + 2, col)
              &&  qrcode.isDark(row + 3, col)
              &&  qrcode.isDark(row + 4, col)
              && !qrcode.isDark(row + 5, col)
              &&  qrcode.isDark(row + 6, col) ) {
            lostPoint += 40;
          }
        }
      }

      // LEVEL4

      var darkCount = 0;

      for (var col = 0; col < moduleCount; col += 1) {
        for (var row = 0; row < moduleCount; row += 1) {
          if (qrcode.isDark(row, col) ) {
            darkCount += 1;
          }
        }
      }

      var ratio = Math.abs(100 * darkCount / moduleCount / moduleCount - 50) / 5;
      lostPoint += ratio * 10;

      return lostPoint;
    };

    return _this;
  }();

  //---------------------------------------------------------------------
  // QRMath
  //---------------------------------------------------------------------

  var QRMath = function() {

    var EXP_TABLE = new Array(256);
    var LOG_TABLE = new Array(256);

    // initialize tables
    for (var i = 0; i < 8; i += 1) {
      EXP_TABLE[i] = 1 << i;
    }
    for (var i = 8; i < 256; i += 1) {
      EXP_TABLE[i] = EXP_TABLE[i - 4]
        ^ EXP_TABLE[i - 5]
        ^ EXP_TABLE[i - 6]
        ^ EXP_TABLE[i - 8];
    }
    for (var i = 0; i < 255; i += 1) {
      LOG_TABLE[EXP_TABLE[i] ] = i;
    }

    var _this = {};

    _this.glog = function(n) {

      if (n < 1) {
        throw 'glog(' + n + ')';
      }

      return LOG_TABLE[n];
    };

    _this.gexp = function(n) {

      while (n < 0) {
        n += 255;
      }

      while (n >= 256) {
        n -= 255;
      }

      return EXP_TABLE[n];
    };

    return _this;
  }();

  //---------------------------------------------------------------------
  // qrPolynomial
  //---------------------------------------------------------------------

  function qrPolynomial(num, shift) {

    if (typeof num.length == 'undefined') {
      throw num.length + '/' + shift;
    }

    var _num = function() {
      var offset = 0;
      while (offset < num.length && num[offset] == 0) {
        offset += 1;
      }
      var _num = new Array(num.length - offset + shift);
      for (var i = 0; i < num.length - offset; i += 1) {
        _num[i] = num[i + offset];
      }
      return _num;
    }();

    var _this = {};

    _this.getAt = function(index) {
      return _num[index];
    };

    _this.getLength = function() {
      return _num.length;
    };

    _this.multiply = function(e) {

      var num = new Array(_this.getLength() + e.getLength() - 1);

      for (var i = 0; i < _this.getLength(); i += 1) {
        for (var j = 0; j < e.getLength(); j += 1) {
          num[i + j] ^= QRMath.gexp(QRMath.glog(_this.getAt(i) ) + QRMath.glog(e.getAt(j) ) );
        }
      }

      return qrPolynomial(num, 0);
    };

    _this.mod = function(e) {

      if (_this.getLength() - e.getLength() < 0) {
        return _this;
      }

      var ratio = QRMath.glog(_this.getAt(0) ) - QRMath.glog(e.getAt(0) );

      var num = new Array(_this.getLength() );
      for (var i = 0; i < _this.getLength(); i += 1) {
        num[i] = _this.getAt(i);
      }

      for (var i = 0; i < e.getLength(); i += 1) {
        num[i] ^= QRMath.gexp(QRMath.glog(e.getAt(i) ) + ratio);
      }

      // recursive call
      return qrPolynomial(num, 0).mod(e);
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // QRRSBlock
  //---------------------------------------------------------------------

  var QRRSBlock = function() {

    var RS_BLOCK_TABLE = [

      // L
      // M
      // Q
      // H

      // 1
      [1, 26, 19],
      [1, 26, 16],
      [1, 26, 13],
      [1, 26, 9],

      // 2
      [1, 44, 34],
      [1, 44, 28],
      [1, 44, 22],
      [1, 44, 16],

      // 3
      [1, 70, 55],
      [1, 70, 44],
      [2, 35, 17],
      [2, 35, 13],

      // 4
      [1, 100, 80],
      [2, 50, 32],
      [2, 50, 24],
      [4, 25, 9],

      // 5
      [1, 134, 108],
      [2, 67, 43],
      [2, 33, 15, 2, 34, 16],
      [2, 33, 11, 2, 34, 12],

      // 6
      [2, 86, 68],
      [4, 43, 27],
      [4, 43, 19],
      [4, 43, 15],

      // 7
      [2, 98, 78],
      [4, 49, 31],
      [2, 32, 14, 4, 33, 15],
      [4, 39, 13, 1, 40, 14],

      // 8
      [2, 121, 97],
      [2, 60, 38, 2, 61, 39],
      [4, 40, 18, 2, 41, 19],
      [4, 40, 14, 2, 41, 15],

      // 9
      [2, 146, 116],
      [3, 58, 36, 2, 59, 37],
      [4, 36, 16, 4, 37, 17],
      [4, 36, 12, 4, 37, 13],

      // 10
      [2, 86, 68, 2, 87, 69],
      [4, 69, 43, 1, 70, 44],
      [6, 43, 19, 2, 44, 20],
      [6, 43, 15, 2, 44, 16],

      // 11
      [4, 101, 81],
      [1, 80, 50, 4, 81, 51],
      [4, 50, 22, 4, 51, 23],
      [3, 36, 12, 8, 37, 13],

      // 12
      [2, 116, 92, 2, 117, 93],
      [6, 58, 36, 2, 59, 37],
      [4, 46, 20, 6, 47, 21],
      [7, 42, 14, 4, 43, 15],

      // 13
      [4, 133, 107],
      [8, 59, 37, 1, 60, 38],
      [8, 44, 20, 4, 45, 21],
      [12, 33, 11, 4, 34, 12],

      // 14
      [3, 145, 115, 1, 146, 116],
      [4, 64, 40, 5, 65, 41],
      [11, 36, 16, 5, 37, 17],
      [11, 36, 12, 5, 37, 13],

      // 15
      [5, 109, 87, 1, 110, 88],
      [5, 65, 41, 5, 66, 42],
      [5, 54, 24, 7, 55, 25],
      [11, 36, 12, 7, 37, 13],

      // 16
      [5, 122, 98, 1, 123, 99],
      [7, 73, 45, 3, 74, 46],
      [15, 43, 19, 2, 44, 20],
      [3, 45, 15, 13, 46, 16],

      // 17
      [1, 135, 107, 5, 136, 108],
      [10, 74, 46, 1, 75, 47],
      [1, 50, 22, 15, 51, 23],
      [2, 42, 14, 17, 43, 15],

      // 18
      [5, 150, 120, 1, 151, 121],
      [9, 69, 43, 4, 70, 44],
      [17, 50, 22, 1, 51, 23],
      [2, 42, 14, 19, 43, 15],

      // 19
      [3, 141, 113, 4, 142, 114],
      [3, 70, 44, 11, 71, 45],
      [17, 47, 21, 4, 48, 22],
      [9, 39, 13, 16, 40, 14],

      // 20
      [3, 135, 107, 5, 136, 108],
      [3, 67, 41, 13, 68, 42],
      [15, 54, 24, 5, 55, 25],
      [15, 43, 15, 10, 44, 16],

      // 21
      [4, 144, 116, 4, 145, 117],
      [17, 68, 42],
      [17, 50, 22, 6, 51, 23],
      [19, 46, 16, 6, 47, 17],

      // 22
      [2, 139, 111, 7, 140, 112],
      [17, 74, 46],
      [7, 54, 24, 16, 55, 25],
      [34, 37, 13],

      // 23
      [4, 151, 121, 5, 152, 122],
      [4, 75, 47, 14, 76, 48],
      [11, 54, 24, 14, 55, 25],
      [16, 45, 15, 14, 46, 16],

      // 24
      [6, 147, 117, 4, 148, 118],
      [6, 73, 45, 14, 74, 46],
      [11, 54, 24, 16, 55, 25],
      [30, 46, 16, 2, 47, 17],

      // 25
      [8, 132, 106, 4, 133, 107],
      [8, 75, 47, 13, 76, 48],
      [7, 54, 24, 22, 55, 25],
      [22, 45, 15, 13, 46, 16],

      // 26
      [10, 142, 114, 2, 143, 115],
      [19, 74, 46, 4, 75, 47],
      [28, 50, 22, 6, 51, 23],
      [33, 46, 16, 4, 47, 17],

      // 27
      [8, 152, 122, 4, 153, 123],
      [22, 73, 45, 3, 74, 46],
      [8, 53, 23, 26, 54, 24],
      [12, 45, 15, 28, 46, 16],

      // 28
      [3, 147, 117, 10, 148, 118],
      [3, 73, 45, 23, 74, 46],
      [4, 54, 24, 31, 55, 25],
      [11, 45, 15, 31, 46, 16],

      // 29
      [7, 146, 116, 7, 147, 117],
      [21, 73, 45, 7, 74, 46],
      [1, 53, 23, 37, 54, 24],
      [19, 45, 15, 26, 46, 16],

      // 30
      [5, 145, 115, 10, 146, 116],
      [19, 75, 47, 10, 76, 48],
      [15, 54, 24, 25, 55, 25],
      [23, 45, 15, 25, 46, 16],

      // 31
      [13, 145, 115, 3, 146, 116],
      [2, 74, 46, 29, 75, 47],
      [42, 54, 24, 1, 55, 25],
      [23, 45, 15, 28, 46, 16],

      // 32
      [17, 145, 115],
      [10, 74, 46, 23, 75, 47],
      [10, 54, 24, 35, 55, 25],
      [19, 45, 15, 35, 46, 16],

      // 33
      [17, 145, 115, 1, 146, 116],
      [14, 74, 46, 21, 75, 47],
      [29, 54, 24, 19, 55, 25],
      [11, 45, 15, 46, 46, 16],

      // 34
      [13, 145, 115, 6, 146, 116],
      [14, 74, 46, 23, 75, 47],
      [44, 54, 24, 7, 55, 25],
      [59, 46, 16, 1, 47, 17],

      // 35
      [12, 151, 121, 7, 152, 122],
      [12, 75, 47, 26, 76, 48],
      [39, 54, 24, 14, 55, 25],
      [22, 45, 15, 41, 46, 16],

      // 36
      [6, 151, 121, 14, 152, 122],
      [6, 75, 47, 34, 76, 48],
      [46, 54, 24, 10, 55, 25],
      [2, 45, 15, 64, 46, 16],

      // 37
      [17, 152, 122, 4, 153, 123],
      [29, 74, 46, 14, 75, 47],
      [49, 54, 24, 10, 55, 25],
      [24, 45, 15, 46, 46, 16],

      // 38
      [4, 152, 122, 18, 153, 123],
      [13, 74, 46, 32, 75, 47],
      [48, 54, 24, 14, 55, 25],
      [42, 45, 15, 32, 46, 16],

      // 39
      [20, 147, 117, 4, 148, 118],
      [40, 75, 47, 7, 76, 48],
      [43, 54, 24, 22, 55, 25],
      [10, 45, 15, 67, 46, 16],

      // 40
      [19, 148, 118, 6, 149, 119],
      [18, 75, 47, 31, 76, 48],
      [34, 54, 24, 34, 55, 25],
      [20, 45, 15, 61, 46, 16]
    ];

    var qrRSBlock = function(totalCount, dataCount) {
      var _this = {};
      _this.totalCount = totalCount;
      _this.dataCount = dataCount;
      return _this;
    };

    var _this = {};

    var getRsBlockTable = function(typeNumber, errorCorrectionLevel) {

      switch(errorCorrectionLevel) {
      case QRErrorCorrectionLevel.L :
        return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 0];
      case QRErrorCorrectionLevel.M :
        return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 1];
      case QRErrorCorrectionLevel.Q :
        return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 2];
      case QRErrorCorrectionLevel.H :
        return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 3];
      default :
        return undefined;
      }
    };

    _this.getRSBlocks = function(typeNumber, errorCorrectionLevel) {

      var rsBlock = getRsBlockTable(typeNumber, errorCorrectionLevel);

      if (typeof rsBlock == 'undefined') {
        throw 'bad rs block @ typeNumber:' + typeNumber +
            '/errorCorrectionLevel:' + errorCorrectionLevel;
      }

      var length = rsBlock.length / 3;

      var list = [];

      for (var i = 0; i < length; i += 1) {

        var count = rsBlock[i * 3 + 0];
        var totalCount = rsBlock[i * 3 + 1];
        var dataCount = rsBlock[i * 3 + 2];

        for (var j = 0; j < count; j += 1) {
          list.push(qrRSBlock(totalCount, dataCount) );
        }
      }

      return list;
    };

    return _this;
  }();

  //---------------------------------------------------------------------
  // qrBitBuffer
  //---------------------------------------------------------------------

  var qrBitBuffer = function() {

    var _buffer = [];
    var _length = 0;

    var _this = {};

    _this.getBuffer = function() {
      return _buffer;
    };

    _this.getAt = function(index) {
      var bufIndex = Math.floor(index / 8);
      return ( (_buffer[bufIndex] >>> (7 - index % 8) ) & 1) == 1;
    };

    _this.put = function(num, length) {
      for (var i = 0; i < length; i += 1) {
        _this.putBit( ( (num >>> (length - i - 1) ) & 1) == 1);
      }
    };

    _this.getLengthInBits = function() {
      return _length;
    };

    _this.putBit = function(bit) {

      var bufIndex = Math.floor(_length / 8);
      if (_buffer.length <= bufIndex) {
        _buffer.push(0);
      }

      if (bit) {
        _buffer[bufIndex] |= (0x80 >>> (_length % 8) );
      }

      _length += 1;
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // qrNumber
  //---------------------------------------------------------------------

  var qrNumber = function(data) {

    var _mode = QRMode.MODE_NUMBER;
    var _data = data;

    var _this = {};

    _this.getMode = function() {
      return _mode;
    };

    _this.getLength = function(buffer) {
      return _data.length;
    };

    _this.write = function(buffer) {

      var data = _data;

      var i = 0;

      while (i + 2 < data.length) {
        buffer.put(strToNum(data.substring(i, i + 3) ), 10);
        i += 3;
      }

      if (i < data.length) {
        if (data.length - i == 1) {
          buffer.put(strToNum(data.substring(i, i + 1) ), 4);
        } else if (data.length - i == 2) {
          buffer.put(strToNum(data.substring(i, i + 2) ), 7);
        }
      }
    };

    var strToNum = function(s) {
      var num = 0;
      for (var i = 0; i < s.length; i += 1) {
        num = num * 10 + chatToNum(s.charAt(i) );
      }
      return num;
    };

    var chatToNum = function(c) {
      if ('0' <= c && c <= '9') {
        return c.charCodeAt(0) - '0'.charCodeAt(0);
      }
      throw 'illegal char :' + c;
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // qrAlphaNum
  //---------------------------------------------------------------------

  var qrAlphaNum = function(data) {

    var _mode = QRMode.MODE_ALPHA_NUM;
    var _data = data;

    var _this = {};

    _this.getMode = function() {
      return _mode;
    };

    _this.getLength = function(buffer) {
      return _data.length;
    };

    _this.write = function(buffer) {

      var s = _data;

      var i = 0;

      while (i + 1 < s.length) {
        buffer.put(
          getCode(s.charAt(i) ) * 45 +
          getCode(s.charAt(i + 1) ), 11);
        i += 2;
      }

      if (i < s.length) {
        buffer.put(getCode(s.charAt(i) ), 6);
      }
    };

    var getCode = function(c) {

      if ('0' <= c && c <= '9') {
        return c.charCodeAt(0) - '0'.charCodeAt(0);
      } else if ('A' <= c && c <= 'Z') {
        return c.charCodeAt(0) - 'A'.charCodeAt(0) + 10;
      } else {
        switch (c) {
        case ' ' : return 36;
        case '$' : return 37;
        case '%' : return 38;
        case '*' : return 39;
        case '+' : return 40;
        case '-' : return 41;
        case '.' : return 42;
        case '/' : return 43;
        case ':' : return 44;
        default :
          throw 'illegal char :' + c;
        }
      }
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // qr8BitByte
  //---------------------------------------------------------------------

  var qr8BitByte = function(data) {

    var _mode = QRMode.MODE_8BIT_BYTE;
    var _data = data;
    var _bytes = qrcode.stringToBytes(data);

    var _this = {};

    _this.getMode = function() {
      return _mode;
    };

    _this.getLength = function(buffer) {
      return _bytes.length;
    };

    _this.write = function(buffer) {
      for (var i = 0; i < _bytes.length; i += 1) {
        buffer.put(_bytes[i], 8);
      }
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // qrKanji
  //---------------------------------------------------------------------

  var qrKanji = function(data) {

    var _mode = QRMode.MODE_KANJI;
    var _data = data;

    var stringToBytes = qrcode.stringToBytesFuncs['SJIS'];
    if (!stringToBytes) {
      throw 'sjis not supported.';
    }
    !function(c, code) {
      // self test for sjis support.
      var test = stringToBytes(c);
      if (test.length != 2 || ( (test[0] << 8) | test[1]) != code) {
        throw 'sjis not supported.';
      }
    }('\u53cb', 0x9746);

    var _bytes = stringToBytes(data);

    var _this = {};

    _this.getMode = function() {
      return _mode;
    };

    _this.getLength = function(buffer) {
      return ~~(_bytes.length / 2);
    };

    _this.write = function(buffer) {

      var data = _bytes;

      var i = 0;

      while (i + 1 < data.length) {

        var c = ( (0xff & data[i]) << 8) | (0xff & data[i + 1]);

        if (0x8140 <= c && c <= 0x9FFC) {
          c -= 0x8140;
        } else if (0xE040 <= c && c <= 0xEBBF) {
          c -= 0xC140;
        } else {
          throw 'illegal char at ' + (i + 1) + '/' + c;
        }

        c = ( (c >>> 8) & 0xff) * 0xC0 + (c & 0xff);

        buffer.put(c, 13);

        i += 2;
      }

      if (i < data.length) {
        throw 'illegal char at ' + (i + 1);
      }
    };

    return _this;
  };

  //=====================================================================
  // GIF Support etc.
  //

  //---------------------------------------------------------------------
  // byteArrayOutputStream
  //---------------------------------------------------------------------

  var byteArrayOutputStream = function() {

    var _bytes = [];

    var _this = {};

    _this.writeByte = function(b) {
      _bytes.push(b & 0xff);
    };

    _this.writeShort = function(i) {
      _this.writeByte(i);
      _this.writeByte(i >>> 8);
    };

    _this.writeBytes = function(b, off, len) {
      off = off || 0;
      len = len || b.length;
      for (var i = 0; i < len; i += 1) {
        _this.writeByte(b[i + off]);
      }
    };

    _this.writeString = function(s) {
      for (var i = 0; i < s.length; i += 1) {
        _this.writeByte(s.charCodeAt(i) );
      }
    };

    _this.toByteArray = function() {
      return _bytes;
    };

    _this.toString = function() {
      var s = '';
      s += '[';
      for (var i = 0; i < _bytes.length; i += 1) {
        if (i > 0) {
          s += ',';
        }
        s += _bytes[i];
      }
      s += ']';
      return s;
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // base64EncodeOutputStream
  //---------------------------------------------------------------------

  var base64EncodeOutputStream = function() {

    var _buffer = 0;
    var _buflen = 0;
    var _length = 0;
    var _base64 = '';

    var _this = {};

    var writeEncoded = function(b) {
      _base64 += String.fromCharCode(encode(b & 0x3f) );
    };

    var encode = function(n) {
      if (n < 0) {
        // error.
      } else if (n < 26) {
        return 0x41 + n;
      } else if (n < 52) {
        return 0x61 + (n - 26);
      } else if (n < 62) {
        return 0x30 + (n - 52);
      } else if (n == 62) {
        return 0x2b;
      } else if (n == 63) {
        return 0x2f;
      }
      throw 'n:' + n;
    };

    _this.writeByte = function(n) {

      _buffer = (_buffer << 8) | (n & 0xff);
      _buflen += 8;
      _length += 1;

      while (_buflen >= 6) {
        writeEncoded(_buffer >>> (_buflen - 6) );
        _buflen -= 6;
      }
    };

    _this.flush = function() {

      if (_buflen > 0) {
        writeEncoded(_buffer << (6 - _buflen) );
        _buffer = 0;
        _buflen = 0;
      }

      if (_length % 3 != 0) {
        // padding
        var padlen = 3 - _length % 3;
        for (var i = 0; i < padlen; i += 1) {
          _base64 += '=';
        }
      }
    };

    _this.toString = function() {
      return _base64;
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // base64DecodeInputStream
  //---------------------------------------------------------------------

  var base64DecodeInputStream = function(str) {

    var _str = str;
    var _pos = 0;
    var _buffer = 0;
    var _buflen = 0;

    var _this = {};

    _this.read = function() {

      while (_buflen < 8) {

        if (_pos >= _str.length) {
          if (_buflen == 0) {
            return -1;
          }
          throw 'unexpected end of file./' + _buflen;
        }

        var c = _str.charAt(_pos);
        _pos += 1;

        if (c == '=') {
          _buflen = 0;
          return -1;
        } else if (c.match(/^\s$/) ) {
          // ignore if whitespace.
          continue;
        }

        _buffer = (_buffer << 6) | decode(c.charCodeAt(0) );
        _buflen += 6;
      }

      var n = (_buffer >>> (_buflen - 8) ) & 0xff;
      _buflen -= 8;
      return n;
    };

    var decode = function(c) {
      if (0x41 <= c && c <= 0x5a) {
        return c - 0x41;
      } else if (0x61 <= c && c <= 0x7a) {
        return c - 0x61 + 26;
      } else if (0x30 <= c && c <= 0x39) {
        return c - 0x30 + 52;
      } else if (c == 0x2b) {
        return 62;
      } else if (c == 0x2f) {
        return 63;
      } else {
        throw 'c:' + c;
      }
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // gifImage (B/W)
  //---------------------------------------------------------------------

  var gifImage = function(width, height) {

    var _width = width;
    var _height = height;
    var _data = new Array(width * height);

    var _this = {};

    _this.setPixel = function(x, y, pixel) {
      _data[y * _width + x] = pixel;
    };

    _this.write = function(out) {

      //---------------------------------
      // GIF Signature

      out.writeString('GIF87a');

      //---------------------------------
      // Screen Descriptor

      out.writeShort(_width);
      out.writeShort(_height);

      out.writeByte(0x80); // 2bit
      out.writeByte(0);
      out.writeByte(0);

      //---------------------------------
      // Global Color Map

      // black
      out.writeByte(0x00);
      out.writeByte(0x00);
      out.writeByte(0x00);

      // white
      out.writeByte(0xff);
      out.writeByte(0xff);
      out.writeByte(0xff);

      //---------------------------------
      // Image Descriptor

      out.writeString(',');
      out.writeShort(0);
      out.writeShort(0);
      out.writeShort(_width);
      out.writeShort(_height);
      out.writeByte(0);

      //---------------------------------
      // Local Color Map

      //---------------------------------
      // Raster Data

      var lzwMinCodeSize = 2;
      var raster = getLZWRaster(lzwMinCodeSize);

      out.writeByte(lzwMinCodeSize);

      var offset = 0;

      while (raster.length - offset > 255) {
        out.writeByte(255);
        out.writeBytes(raster, offset, 255);
        offset += 255;
      }

      out.writeByte(raster.length - offset);
      out.writeBytes(raster, offset, raster.length - offset);
      out.writeByte(0x00);

      //---------------------------------
      // GIF Terminator
      out.writeString(';');
    };

    var bitOutputStream = function(out) {

      var _out = out;
      var _bitLength = 0;
      var _bitBuffer = 0;

      var _this = {};

      _this.write = function(data, length) {

        if ( (data >>> length) != 0) {
          throw 'length over';
        }

        while (_bitLength + length >= 8) {
          _out.writeByte(0xff & ( (data << _bitLength) | _bitBuffer) );
          length -= (8 - _bitLength);
          data >>>= (8 - _bitLength);
          _bitBuffer = 0;
          _bitLength = 0;
        }

        _bitBuffer = (data << _bitLength) | _bitBuffer;
        _bitLength = _bitLength + length;
      };

      _this.flush = function() {
        if (_bitLength > 0) {
          _out.writeByte(_bitBuffer);
        }
      };

      return _this;
    };

    var getLZWRaster = function(lzwMinCodeSize) {

      var clearCode = 1 << lzwMinCodeSize;
      var endCode = (1 << lzwMinCodeSize) + 1;
      var bitLength = lzwMinCodeSize + 1;

      // Setup LZWTable
      var table = lzwTable();

      for (var i = 0; i < clearCode; i += 1) {
        table.add(String.fromCharCode(i) );
      }
      table.add(String.fromCharCode(clearCode) );
      table.add(String.fromCharCode(endCode) );

      var byteOut = byteArrayOutputStream();
      var bitOut = bitOutputStream(byteOut);

      // clear code
      bitOut.write(clearCode, bitLength);

      var dataIndex = 0;

      var s = String.fromCharCode(_data[dataIndex]);
      dataIndex += 1;

      while (dataIndex < _data.length) {

        var c = String.fromCharCode(_data[dataIndex]);
        dataIndex += 1;

        if (table.contains(s + c) ) {

          s = s + c;

        } else {

          bitOut.write(table.indexOf(s), bitLength);

          if (table.size() < 0xfff) {

            if (table.size() == (1 << bitLength) ) {
              bitLength += 1;
            }

            table.add(s + c);
          }

          s = c;
        }
      }

      bitOut.write(table.indexOf(s), bitLength);

      // end code
      bitOut.write(endCode, bitLength);

      bitOut.flush();

      return byteOut.toByteArray();
    };

    var lzwTable = function() {

      var _map = {};
      var _size = 0;

      var _this = {};

      _this.add = function(key) {
        if (_this.contains(key) ) {
          throw 'dup key:' + key;
        }
        _map[key] = _size;
        _size += 1;
      };

      _this.size = function() {
        return _size;
      };

      _this.indexOf = function(key) {
        return _map[key];
      };

      _this.contains = function(key) {
        return typeof _map[key] != 'undefined';
      };

      return _this;
    };

    return _this;
  };

  var createDataURL = function(width, height, getPixel) {
    var gif = gifImage(width, height);
    for (var y = 0; y < height; y += 1) {
      for (var x = 0; x < width; x += 1) {
        gif.setPixel(x, y, getPixel(x, y) );
      }
    }

    var b = byteArrayOutputStream();
    gif.write(b);

    var base64 = base64EncodeOutputStream();
    var bytes = b.toByteArray();
    for (var i = 0; i < bytes.length; i += 1) {
      base64.writeByte(bytes[i]);
    }
    base64.flush();

    return 'data:image/gif;base64,' + base64;
  };

  //---------------------------------------------------------------------
  // returns qrcode function.

  return qrcode;
}();

// multibyte support
!function() {

  qrcode.stringToBytesFuncs['UTF-8'] = function(s) {
    // http://stackoverflow.com/questions/18729405/how-to-convert-utf8-string-to-byte-array
    function toUTF8Array(str) {
      var utf8 = [];
      for (var i=0; i < str.length; i++) {
        var charcode = str.charCodeAt(i);
        if (charcode < 0x80) utf8.push(charcode);
        else if (charcode < 0x800) {
          utf8.push(0xc0 | (charcode >> 6),
              0x80 | (charcode & 0x3f));
        }
        else if (charcode < 0xd800 || charcode >= 0xe000) {
          utf8.push(0xe0 | (charcode >> 12),
              0x80 | ((charcode>>6) & 0x3f),
              0x80 | (charcode & 0x3f));
        }
        // surrogate pair
        else {
          i++;
          // UTF-16 encodes 0x10000-0x10FFFF by
          // subtracting 0x10000 and splitting the
          // 20 bits of 0x0-0xFFFFF into two halves
          charcode = 0x10000 + (((charcode & 0x3ff)<<10)
            | (str.charCodeAt(i) & 0x3ff));
          utf8.push(0xf0 | (charcode >>18),
              0x80 | ((charcode>>12) & 0x3f),
              0x80 | ((charcode>>6) & 0x3f),
              0x80 | (charcode & 0x3f));
        }
      }
      return utf8;
    }
    return toUTF8Array(s);
  };

}();

(function (factory) {
  if (typeof define === 'function' && define.amd) {
      define([], factory);
  } else if (typeof exports === 'object') {
      module.exports = factory();
  }
}(function () {
    return qrcode;
}));

const COUNTRIES=["AF","AL","DZ","AD","AO","AG","AR","AM","AU","AT","AZ","BS","BH","BD","BB","BY","BE","BZ","BJ","BT","BO","BA","BW","BR","BN","BG","BF","BI","CV","KH","CM","CA","CF","TD","CL","CN","CO","KM","CG","CD","CR","CI","HR","CU","CY","CZ","DK","DJ","DM","DO","EC","EG","SV","GQ","ER","EE","SZ","ET","FJ","FI","FR","GA","GM","GE","DE","GH","GR","GD","GT","GN","GW","GY","HT","HN","HU","IS","IN","ID","IR","IQ","IE","IL","IT","JM","JP","JO","KZ","KE","KI","KP","KR","KW","KG","LA","LV","LB","LS","LR","LY","LI","LT","LU","MG","MW","MY","MV","ML","MT","MH","MR","MU","MX","FM","MD","MC","MN","ME","MA","MZ","MM","NA","NR","NP","NL","NZ","NI","NE","NG","MK","NO","OM","PK","PW","PS","PA","PG","PY","PE","PH","PL","PT","QA","RO","RU","RW","KN","LC","VC","WS","SM","ST","SA","SN","RS","SC","SL","SG","SK","SI","SB","SO","ZA","SS","ES","LK","SD","SR","SE","CH","SY","TJ","TZ","TH","TL","TG","TO","TT","TN","TR","TM","TV","UG","UA","AE","GB","US","UY","UZ","VU","VA","VE","VN","YE","ZM","ZW"]
;
'use strict';
const $=(s)=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let lang=localStorage.getItem('tilpass_lang')||'ru'; if(!['ru','uz','en'].includes(lang))lang='ru';
const L=(ru,uz,en)=>({ru,uz,en}),t=(ru,uz,en)=>L(ru,uz,en)[lang],tr=o=>o?.[lang]||o?.ru||'';
const langs={ru:'Русский',uz:"O‘zbekcha",en:'English'};
const I={
 academy:{icon:'▣',title:L('Академия МВД','IIV Akademiyasi','MIA Academy'),category:L('Образование','Ta’lim','Education'),description:L('Посещения, приём, учебная информация и справочная служба.','Tashrif, qabul, o‘quv ma’lumotlari va ma’lumotnoma.','Visits, admissions, academic information and reception.'),topics:[L('Приёмная','Qabulxona','Reception'),L('Документы','Hujjatlar','Documents'),L('Навигация','Yo‘l topish','Directions')],phrases:[
 L('Где находится приёмная?','Qabulxona qayerda?','Where is the reception desk?'),
 L('Я хотел бы узнать о поступлении.','O‘qishga kirish haqida ma’lumot olmoqchiman.','I would like information about admissions.'),
 L('Какие документы мне нужны?','Menga qanday hujjatlar kerak?','What documents do I need?'),
 L('Мне нужна помощь на английском языке.','Menga ingliz tilida yordam kerak.','I need assistance in English.')]},
 airport:{icon:'✈',title:L('Международный аэропорт Ташкента','Toshkent xalqaro aeroporti','Tashkent International Airport'),category:L('Транспорт','Transport','Transport'),description:L('Информация о рейсах, багаж, документы и помощь пассажирам.','Parvozlar, yuk, hujjatlar va yo‘lovchilar uchun yordam.','Flight information, baggage, documents and passenger assistance.'),topics:[L('Багаж','Bagaj','Baggage'),L('Справочная','Ma’lumot','Information'),L('Документы','Hujjatlar','Documents')],phrases:[
 L('Я потерял свой паспорт.','Pasportimni yo‘qotdim.','I have lost my passport.'),
 L('Мой багаж не прибыл.','Bagajim yetib kelmadi.','My baggage has not arrived.'),
 L('Где находится стойка информации?','Ma’lumot stoli qayerda?','Where is the information desk?'),
 L('Мне нужна помощь на английском языке.','Menga ingliz tilida yordam kerak.','I need assistance in English.')]},
 hospital:{icon:'✚',title:L('Городская больница','Shahar shifoxonasi','City hospital'),category:L('Здравоохранение','Sog‘liqni saqlash','Healthcare'),description:L('Регистратура, запись на приём, навигация и языковая поддержка.','Ro‘yxatxona, qabulga yozilish, yo‘l topish va til yordami.','Reception, appointments, directions and language support.'),topics:[L('Регистратура','Ro‘yxatxona','Reception'),L('Запись на приём','Qabulga yozilish','Appointment'),L('Навигация','Yo‘l topish','Directions')],phrases:[
 L('Где находится регистратура?','Ro‘yxatxona qayerda?','Where is the reception desk?'),
 L('Я хотел бы записаться на приём.','Qabulga yozilmoqchiman.','I would like to make an appointment.'),
 L('Мне нужен переводчик.','Menga tarjimon kerak.','I need an interpreter.'),
 L('Мне нужна помощь на английском языке.','Menga ingliz tilida yordam kerak.','I need assistance in English.')]},
 cafe:{icon:'☕',title:L('Кофейня','Qahvaxona','Coffee shop'),category:L('Кафе и рестораны','Kafe va restoranlar','Food & drink'),description:L('Меню, заказ, оплата и аллергены.','Menyu, buyurtma, to‘lov va allergenlar.','Menu, ordering, payment and allergens.'),topics:[L('Меню','Menyu','Menu'),L('Заказ','Buyurtma','Order'),L('Оплата','To‘lov','Payment')],phrases:[
 L('Можно посмотреть меню?','Menyuni ko‘rsam bo‘ladimi?','May I see the menu?'),
 L('Я хотел бы кофе с молоком.','Sutli qahva ichmoqchiman.','I would like a coffee with milk.'),
 L('Есть ли в этом напитке орехи?','Bu ichimlikda yong‘oq bormi?','Does this drink contain nuts?'),
 L('Можно оплатить картой?','Karta orqali to‘lasam bo‘ladimi?','Can I pay by card?')]},
 hotel:{icon:'▤',title:L('Гостиница','Mehmonxona','Hotel'),category:L('Туризм','Turizm','Tourism'),description:L('Бронирование, заселение, услуги и справочная информация.','Bron qilish, joylashish, xizmatlar va ma’lumot.','Reservations, check-in, services and information.'),topics:[L('Бронирование','Bron qilish','Reservation'),L('Заселение','Joylashish','Check-in'),L('Услуги','Xizmatlar','Services')],phrases:[
 L('У меня есть бронь.','Menda bron bor.','I have a reservation.'),
 L('Во сколько выселение?','Chiqish vaqti soat nechada?','What time is check-out?'),
 L('Включён ли завтрак?','Nonushta narxga kiritilganmi?','Is breakfast included?'),
 L('Мне нужна помощь с багажом.','Bagajim bilan yordam kerak.','I need help with my luggage.')]},
 mall:{icon:'▦',title:L('Торговый центр','Savdo markazi','Shopping centre'),category:L('Торговля','Savdo','Shopping'),description:L('Магазины, навигация, возврат покупки и служба информации.','Do‘konlar, yo‘l topish, xaridni qaytarish va ma’lumot.','Shops, navigation, returns and information.'),topics:[L('Навигация','Yo‘l topish','Directions'),L('Покупки','Xaridlar','Shopping'),L('Информация','Ma’lumot','Information')],phrases:[
 L('Где находится служба информации?','Ma’lumot xizmati qayerda?','Where is the information desk?'),
 L('Где ближайший выход?','Eng yaqin chiqish qayerda?','Where is the nearest exit?'),
 L('Я хотел бы вернуть покупку.','Xaridimni qaytarmoqchiman.','I would like to return this purchase.'),
 L('Где находится туалет?','Hojatxona qayerda?','Where is the restroom?')]},
 restaurant:{icon:'♨',title:L('Ресторан','Restoran','Restaurant'),category:L('Кафе и рестораны','Kafe va restoranlar','Food & drink'),description:L('Столики, блюда, состав продуктов и счёт.','Stollar, taomlar, tarkib va hisob.','Tables, meals, ingredients and the bill.'),topics:[L('Столик','Stol','Table'),L('Меню','Menyu','Menu'),L('Счёт','Hisob','Bill')],phrases:[
 L('Можно столик на двоих?','Ikki kishilik stol bo‘ladimi?','Could we have a table for two?'),
 L('Есть ли вегетарианские блюда?','Vegetarian taomlar bormi?','Are there vegetarian dishes?'),
 L('Пожалуйста, расскажите о составе блюда.','Iltimos, taom tarkibini ayting.','Please tell me the ingredients of this dish.'),
 L('Можно счёт, пожалуйста?','Iltimos, hisobni olib keling.','Could I have the bill, please?')]},
 railway:{icon:'▰',title:L('Железнодорожный вокзал','Temir yo‘l vokzali','Railway station'),category:L('Транспорт','Transport','Transport'),description:L('Билеты, расписание, платформы и справочная.','Chiptalar, jadval, platformalar va ma’lumot.','Tickets, schedules, platforms and information.'),topics:[L('Билеты','Chiptalar','Tickets'),L('Расписание','Jadval','Schedule'),L('Платформа','Platforma','Platform')],phrases:[
 L('Где билетная касса?','Chipta kassasi qayerda?','Where is the ticket office?'),
 L('На какую платформу мне идти?','Qaysi platformaga borishim kerak?','Which platform should I go to?'),
 L('Во сколько отправляется поезд?','Poyezd soat nechada jo‘naydi?','What time does the train depart?'),
 L('Мне нужна помощь с билетом.','Chipta bo‘yicha yordam kerak.','I need help with my ticket.')]},
 museum:{icon:'▥',title:L('Музей','Muzey','Museum'),category:L('Культура','Madaniyat','Culture'),description:L('Вход, экскурсии, расписание и правила посещения.','Kirish, ekskursiya, ish vaqti va tashrif qoidalari.','Admission, tours, opening hours and visitor rules.'),topics:[L('Билеты','Chiptalar','Tickets'),L('Экскурсии','Ekskursiya','Tours'),L('Посещение','Tashrif','Visit')],phrases:[
 L('Сколько стоит билет?','Chipta qancha turadi?','How much is a ticket?'),
 L('Есть ли экскурсия на английском?','Ingliz tilida ekskursiya bormi?','Is there a tour in English?'),
 L('Можно ли фотографировать?','Suratga olish mumkinmi?','May I take photos?'),
 L('Во сколько закрывается музей?','Muzey soat nechada yopiladi?','What time does the museum close?')]},
 bank:{icon:'▧',title:L('Банк','Bank','Bank'),category:L('Финансовые услуги','Moliyaviy xizmatlar','Financial services'),description:L('Справочная, очередь и общие вопросы обслуживания.','Ma’lumot, navbat va umumiy xizmat savollari.','Information, queues and general service questions.'),topics:[L('Справочная','Ma’lumot','Information'),L('Очередь','Navbat','Queue'),L('Обслуживание','Xizmat','Service')],phrases:[
 L('Где находится касса?','Kassa qayerda?','Where is the cashier?'),
 L('Как получить номер очереди?','Navbat raqamini qanday olaman?','How do I get a queue number?'),
 L('Есть ли сотрудник, говорящий по-английски?','Ingliz tilida gapiradigan xodim bormi?','Is there an English-speaking staff member?'),
 L('Мне нужно узнать часы работы.','Ish vaqtini bilmoqchiman.','I would like to know the opening hours.')]},
 'tourist-police':{icon:'TP',title:L('Туристическая полиция','Turistik politsiya','Tourist Police'),category:L('Общественная безопасность','Jamoat xavfsizligi','Public safety'),description:L('Демонстрационная языковая помощь туристам, информация и тестовые обращения.','Turistlar uchun demo til yordami, ma’lumot va test murojaatlar.','Demo multilingual assistance, information and tourist requests.'),topics:[L('Документы','Hujjatlar','Documents'),L('Помощь туристу','Turistga yordam','Tourist assistance'),L('Языковая помощь','Til yordami','Language assistance')],phrases:[
 L('Я потерял свой паспорт.','Pasportimni yo‘qotdim.','I have lost my passport.'),
 L('Мне нужна помощь туристической полиции.','Menga turistik politsiya yordami kerak.','I need help from the tourist police.'),
 L('Я не понимаю по-узбекски. Мне нужен переводчик.','Men o‘zbekchani tushunmayman. Menga tarjimon kerak.','I do not understand Uzbek. I need an interpreter.'),
 L('Где находится ближайший пункт помощи туристам?','Eng yaqin turistlarga yordam punkti qayerda?','Where is the nearest tourist assistance point?'),
 L('Я заблудился. Помогите, пожалуйста.','Adashib qoldim. Iltimos, yordam bering.','I am lost. Please help me.')]}
};
const replies=[
 L('Здравствуйте! Мы готовы вам помочь.','Assalomu alaykum! Sizga yordam berishga tayyormiz.','Hello! We are ready to help you.'),
 L('Пожалуйста, обратитесь к сотруднику справочной службы.','Iltimos, ma’lumot xizmati xodimiga murojaat qiling.','Please speak to an information desk employee.'),
 L('Пожалуйста, уточните свой вопрос.','Iltimos, savolingizga aniqlik kiriting.','Please clarify your question.'),
 L('Сотрудник сможет объяснить дальнейшие действия.','Xodim keyingi qadamlarni tushuntirib beradi.','A staff member can explain the next steps.')];
const generic=[L('Здравствуйте. Мне нужна помощь.','Assalomu alaykum. Menga yordam kerak.','Hello. I need assistance.'),L('Я не понимаю. Пожалуйста, говорите медленнее.','Tushunmadim. Iltimos, sekinroq gapiring.','I do not understand. Please speak more slowly.'),L('Спасибо за помощь.','Yordamingiz uchun rahmat.','Thank you for your help.')];
const common=[
 L('Я хотел бы забронировать номер.','Xona bron qilmoqchiman.','I would like to book a room.'),
 L('Я хотел бы заказать кофе.','Qahva buyurtma qilmoqchiman.','I would like to order a coffee.'),
 L('Здравствуйте, мне нужна помощь.','Assalomu alaykum, menga yordam kerak.','Hello, I need help.'),
 L('Где находится ближайшая автобусная остановка?','Eng yaqin avtobus bekati qayerda?','Where is the nearest bus stop?'),
 L('Я потерял свой багаж.','Bagajimni yo‘qotdim.','I lost my luggage.'),
 L('Где мой багаж?','Bagajim qayerda?','Where is my luggage?'),
 L('Мне нужно такси.','Menga taksi kerak.','I need a taxi.'),
 L('Сколько это стоит?','Bu qancha turadi?','How much does it cost?'),
 L('Я хотел бы посетить центр города завтра.','Men ertaga shahar markaziga tashrif buyurmoqchiman.','I would like to visit the city centre tomorrow.'),
 L('У вас есть свободный номер на сегодня?','Bugun bo‘sh xona bormi?','Do you have a room available tonight?'),
 L('Мы можем помочь вам сейчас.','Hozir sizga yordam bera olamiz.','We can help you now.'),
 L('Пожалуйста, подождите здесь.','Iltimos, shu yerda kuting.','Please wait here.'),
 L('Я не говорю по-узбекски.','Men o‘zbekcha gapira olmayman.','I do not speak Uzbek.'),
 L('Где находится туалет?','Hojatxona qayerda?','Where is the bathroom?'),
 L('Где находится отель?','Mehmonxona qayerda?','Where is the hotel?'),
 L('Я хотел бы узнать расписание.','Jadvalni bilmoqchiman.','I would like to know the schedule.')
];
const phrasebook=[...Object.values(I).flatMap(v=>v.phrases),...replies,...generic,...common];
const norm=s=>s.toLowerCase().trim().replace(/[.!?]+$/,'').replace(/[’‘ʻ]/g,"'").replace(/\s+/g,' ');
const validRoom=s=>/^[A-Z0-9]{8,16}$/.test(s||'');
const makeRoom=()=>Array.from(crypto.getRandomValues(new Uint8Array(9)),n=>'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[n%32]).join('');
const url=new URL(location.href);
let place=Object.hasOwn(I,url.searchParams.get('place'))?url.searchParams.get('place'):null;
let view=place?'place':['desk','qr','inbox','tools','profile','live','offline','guide','sos','analytics','heritage','laws','traditions','practice'].includes(url.searchParams.get('view'))?url.searchParams.get('view'):'home';
let room=(url.searchParams.get('room')||'').toUpperCase(), visitorCode=validRoom(room)?room:localStorage.getItem('tilpass_visitor')||makeRoom();
localStorage.setItem('tilpass_visitor',visitorCode);
let deskCode=validRoom(room)?room:localStorage.getItem('tilpass_desk')||'';
let draft={source:lang,topic:0,original:'',translated:'',mode:'',sentId:null,audio:null,priority:'normal'};
const HISTORY='tilpass_history_v2';
let historyItems=[];localStorage.removeItem(HISTORY);
const saveHistory=()=>{}; // request history is stored in the signed-in account on the server
const restoreTicket=(id,r)=>{if(!/^[0-9a-f-]{36}$/i.test(id||'')||!validRoom(r))return false;if(!historyItems.some(h=>h.id===id)){historyItems.unshift({id,room:r,created:Date.now(),seen:'',restored:true});saveHistory()}return true};
if(view==='inbox'&&url.searchParams.get('ticket')&&validRoom(room))restoreTicket(url.searchParams.get('ticket'),room);
let citizenItems=[],citizenId=null,historyLoading=false,historyMessage='',recognition=null,recording=null,recordTimer=null;
const unread=()=>historyItems.filter(h=>h.newReply).length;
const newDraft=()=>({source:lang,topic:0,original:'',translated:'',mode:'',sentId:null,audio:null,priority:'normal'});

let activeId=null,items=[],refreshTimer=null,contrast=localStorage.getItem('tilpass_contrast')==='1',large=localStorage.getItem('tilpass_large')==='1';
let status={ready:false,ai:false},toastTimer;
const show=(s)=>{let e=$('#toast'); e.textContent=s;e.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>e.classList.remove('show'),3300)};
function navigate(v,p){
 if(view==='practice'&&v!=='practice')vpReset();
 view=v;place=p||null;let u=new URL(location.href);u.search='';if(v==='place')u.searchParams.set('place',p);else if(v!=='home')u.searchParams.set('view',v);
 if(v==='qr'&&roomValid(chatRoom))u.searchParams.set('chat',chatRoom);if(validRoom(room)&&v!=='desk'&&v!=='inbox')u.searchParams.set('room',room);
 history.pushState({},'',u);stopVoice();try{liveSpeech?.abort()}catch{}draft=newDraft();activeId=null;render();window.scrollTo({top:0,behavior:'smooth'});
}
window.addEventListener('popstate',()=>{if(view==='practice')vpReset();const u=new URL(location.href);place=Object.hasOwn(I,u.searchParams.get('place'))?u.searchParams.get('place'):null;view=readView(u);room=(u.searchParams.get('room')||'').toUpperCase();stopVoice();draft=newDraft();if(view==='inbox'&&u.searchParams.get('ticket'))restoreTicket(u.searchParams.get('ticket'),room);render()});
const logo=()=>'<span class="brandmark" aria-hidden="true"></span><span>TILPASS <small>AI</small></span>';
function header(){const nav=(v,label)=>'<button data-nav="'+v+'" class="'+(view===v?'active':'')+'">'+label+'</button>';return '<header class="nav"><div class="wrap navin"><button class="brand" style="background:transparent;padding:0;color:inherit" data-nav="home" aria-label="TILPASS AI">'+logo()+'</button><nav class="navlinks" aria-label="'+t('Навигация','Navigatsiya','Navigation')+'">'+nav('home',t('Главная','Bosh sahifa','Home'))+nav('tools',t('Инструменты','Vositalar','Tools'))+nav('heritage',t('Памятники','Tarixiy obidalar','Monuments'))+nav('laws',t('Законы','Qonunlar','Laws'))+nav('traditions',t('Традиции','Urf-odatlar','Customs'))+nav('qr',t('Общение','Muloqot','Communication'))+nav('practice',t('Виртуальная практика','Virtual amaliyot','Virtual practice'))+nav('inbox',t('Мои обращения','Murojaatlarim','My requests')+' <span id="unreadMark" class="nav-count" '+(unread()?'':'hidden')+'>'+unread()+'</span>')+'</nav><div class="tools"><button id="fontSize" class="ghost" title="'+t('Увеличить текст','Matnni kattalashtirish','Larger text')+'">A'+(large?'−':'+')+'</button><button id="contrast" class="ghost" title="'+t('Контраст','Kontrast','Contrast')+'">◐</button>'+langSelect('lang',lang)+(isRegistered()?'<button class="profile-button" data-nav="profile" title="'+t('Профиль','Profil','Profile')+'"><span>'+esc(account.profile.name.slice(0,1).toUpperCase())+'</span><b>'+esc(account.profile.name)+'</b></button>':(!account.loading?'<button type="button" class="sign-in-small" data-auth-open="login">'+t('Вход','Kirish','Sign in')+'</button>':''))+'</div></div></header>'}
function footer(){return '<footer class="footer"><div class="wrap footerin"><div><strong>TILPASS AI</strong> · '+t('Языковая доступность общественных услуг','Davlat xizmatlarining til bo‘yicha qulayligi','Language access for public services')+'<br>'+t('Независимый прототип для хакатона. Не является официальной системой учреждений.','Mustaqil hakaton prototipi. Muassasalarning rasmiy tizimi emas.','Independent hackathon prototype. Not an official system of any institution.')+'</div><div>'+t('Тестовые обращения доступны до 7 дней.','Sinov murojaatlari 7 kungacha mavjud.','Demo requests are available for up to 7 days.')+'</div></div></footer>'}
function placeCard(id,p){return '<article class="card place-card"><div class="place-art '+id+'"><span class="artlabel">'+esc(tr(p.category))+'</span><div class="articon" aria-hidden="true">'+p.icon+'</div></div><div class="place-info"><h3>'+esc(tr(p.title))+'</h3><p>'+esc(tr(p.description))+'</p><div class="actions"><button class="btn" data-place="'+id+'">'+t('Открыть сервис','Xizmatni ochish','Open service')+'</button><button class="btn outline qrbtn" data-qr="'+id+'">QR</button></div></div></article>'}
function homeLegacy(){return '<main class="wrap"><section class="hero"><div><span class="pill"><span class="dot"></span>'+t('Многоязычная общественная безопасность','Ko‘p tilli jamoat xavfsizligi','Multilingual public safety')+'</span><h1>'+t('Язык не должен быть <em>барьером.</em>','Til <em>to‘siq</em> bo‘lmasligi kerak.','Language should never be a <em>barrier.</em>')+'</h1><p>'+t('Обращайтесь в общественные учреждения на своём языке. TILPASS соединяет граждан и сотрудников — быстро, понятно и доступно.','Jamoat muassasalariga o‘z tilingizda murojaat qiling. TILPASS fuqarolar va xodimlarni tez, tushunarli va qulay tarzda bog‘laydi.','Access public services in your own language. TILPASS connects people and staff — quickly, clearly and accessibly.')+'</p><div class="actions"><button class="btn mint" data-nav="institutions">'+t('Выбрать учреждение','Muassasani tanlash','Choose an institution')+'</button><button class="btn dark-outline" data-nav="qr">'+t('Открыть QR-коды','QR-kodlarni ochish','Explore QR codes')+'</button></div></div><div class="hero-demo"><div class="mini"><div class="mini-head"><span>✈ &nbsp; '+t('Аэропорт Ташкента','Toshkent aeroporti','Tashkent Airport')+'</span><span class="badge">'+t('Демо','Demo','Demo')+'</span></div><div class="mock-title">'+t('Языковой мост','Til ko‘prigi','Language bridge')+'</div><div class="tiny">English · O‘zbekcha</div><div class="mini-msg"><small>ENGLISH · '+t('Гражданин','Fuqaro','Citizen')+'</small>I have lost my passport.</div><div class="mini-msg translate"><small>O‘ZBEKCHA · '+t('Перевод','Tarjima','Translation')+'</small>Pasportimni yo‘qotdim.</div><div class="wave"><i>●</i>'+[12,25,17,33,25,13,31,19,27,12,22,14].map(h=>'<b style="height:'+h+'px"></b>').join('')+'<span>'+t('Голос → текст','Ovoz → matn','Voice to text')+'</span></div></div><span class="float-tag">✓ '+t('Понятно на любом языке','Har tilda tushunarli','Understood across languages')+'</span><span class="hero-note">'+t('Без скачивания приложения · Доступ по QR','Ilova yuklamasdan · QR orqali','No app download · QR access')+'</span></div></section><div class="metrics"><div class="metric"><span class="tile-icon">文</span><div><strong>3</strong><span>'+t('Языка интерфейса','Interfeys tili','Interface languages')+'</span></div></div><div class="metric"><span class="tile-icon">▦</span><div><strong>'+Object.keys(I).length+'</strong><span>'+t('Демо-учреждения','Demo muassasa','Demo institutions')+'</span></div></div><div class="metric"><span class="tile-icon">QR</span><div><strong>1</strong><span>'+t('Скан — прямой доступ','Skan — bevosita kirish','Scan — direct access')+'</span></div></div></div><section id="institutions" class="section"><div class="sectionhead"><div><h2>'+t('Выберите учреждение','Muassasani tanlang','Choose an institution')+'</h2><p>'+t('Начните обращение или сохраните QR-код для быстрого доступа.','Murojaatni boshlang yoki QR-kodni saqlang.','Start a request or save the QR code for quick access.')+'</p></div><a href="?view=qr" data-nav="qr">'+t('Все QR-коды','Barcha QR-kodlar','All QR codes')+'</a></div><div class="catalog-controls"><input id="catalogSearch" type="search" placeholder="'+t('Поиск учреждения…','Muassasani qidirish…','Find an institution…')+'"><select class="formselect" id="categoryFilter"><option value="">'+t('Все категории','Barcha toifalar','All categories')+'</option>'+[...new Set(Object.values(I).map(p=>tr(p.category)))].map(c=>'<option value="'+esc(c)+'">'+esc(c)+'</option>').join('')+'</select></div><div id="placeCards" class="cards">'+Object.entries(I).map(([id,p])=>placeCard(id,p)).join('')+'</div></section><section class="section"><div class="sectionhead"><div><h2>'+t('Как работает TILPASS','TILPASS qanday ishlaydi','How TILPASS works')+'</h2></div></div><div class="how"><article class="card"><div class="tile-icon">▦</div><h3>'+t('Сканируйте QR','QR-kodni skanerlang','Scan a QR code')+'</h3><p>'+t('Откройте страницу нужного учреждения прямо в браузере.','Kerakli muassasa sahifasini brauzerda oching.','Open the institution’s page directly in your browser.')+'</p></article><article class="card"><div class="tile-icon">文</div><h3>'+t('Говорите на своём языке','O‘z tilingizda gapiring','Speak your language')+'</h3><p>'+t('Выберите готовую фразу или введите текст, используйте голос там, где он поддерживается.','Tayyor iborani tanlang yoki matn kiriting, imkon bo‘lsa ovozdan foydalaning.','Choose a prepared phrase or enter text, using voice where supported.')+'</p></article><article class="card"><div class="tile-icon">✓</div><h3>'+t('Получите ответ','Javob oling','Get a response')+'</h3><p>'+t('Сотрудник в демо-сессии увидит обращение и сможет ответить.','Xodim demo sessiyada murojaatni ko‘radi va javob beradi.','A staff member in the demo session can review and respond.')+'</p></article></div></section><div class="notice">'+t('Демонстрация: не отправляйте паспортные, медицинские или другие персональные данные. Система не связана с реальными службами.','Demo: pasport, tibbiy yoki boshqa shaxsiy ma’lumotlarni yubormang. Tizim haqiqiy xizmatlarga ulanmagan.','Demo only: do not submit passport, medical or other personal information. This system is not connected to real services.')+'</div></main>'}
function qrPageLegacy(){return '<main class="wrap"><div class="page-head"><h1>'+t('Цифровые паспорта учреждений','Muassasalarning raqamli pasportlari','Digital institution passes')+'</h1><p>'+t('Готовые QR-коды ведут непосредственно на страницы учреждений. Скачайте PNG или распечатайте для демонстрации.','Tayyor QR-kodlar muassasa sahifalariga olib boradi. PNG yuklab oling yoki chop eting.','Ready-to-scan QR codes open institution pages directly. Download a PNG or print for the demonstration.')+'</p></div><div class="qr-grid">'+Object.entries(I).map(([id,p])=>'<article class="card qr-card"><span class="badge blue">'+esc(tr(p.category))+'</span><h3 style="margin-top:12px">'+esc(tr(p.title))+'</h3><img src="/qr/'+id+'.png" alt="QR — '+esc(tr(p.title))+'"><p>'+t('Демонстрационный QR-код','Namoyish QR-kodi','Demonstration QR code')+'</p><a class="btn" href="/qr/'+id+'.png" download="TILPASS-'+id+'.png">'+t('Скачать PNG','PNG yuklab olish','Download PNG')+'</a><button class="btn outline full" data-place="'+id+'">'+t('Открыть страницу','Sahifani ochish','Open page')+'</button><button class="btn outline full" data-copyplace="'+id+'">'+t('Копировать ссылку','Havolani nusxalash','Copy link')+'</button></article>').join('')+'</div><div class="notice" style="margin-top:20px">'+t('QR-коды ведут на прототип, а не на официальные веб-сайты учреждений.','QR-kodlar rasmiy saytlarga emas, prototipga olib boradi.','The QR codes link to this prototype, not official institution websites.')+'</div></main>'}
function placePage(){const p=I[place];return '<main class="wrap"><div class="page-head"><button data-nav="institutions" class="breadcrumb" style="border:0;background:transparent;padding:0">'+t('Все учреждения','Barcha muassasalar','All institutions')+'</button><span class="badge blue" style="margin-left:10px">'+t('Демонстрационный сервис','Demo xizmat','Demo service')+'</span><h1>'+esc(tr(p.title))+'</h1><p>'+esc(tr(p.description))+'</p></div>'+(draft.priority==='urgent'?'<div class="sos-warning"><strong>'+t('Тестовый приоритет SOS','Test SOS ustuvorligi','Demo SOS priority')+'</strong><p>'+t('Это только симуляция, не обращение в экстренную службу.','Bu faqat sinov, rasmiy tezkor xizmatga murojaat emas.','Simulation only, does not contact emergency services.')+'</p></div>':'')+'<div class="notice">'+t('Только тестовые обращения. Не вводите персональные данные. При реальной чрезвычайной ситуации обращайтесь непосредственно в экстренные службы.','Faqat sinov murojaatlari. Shaxsiy ma’lumot kiritmang. Haqiqiy favqulodda vaziyatda bevosita tezkor xizmatga murojaat qiling.','Demo requests only. Do not enter personal information. For a real emergency, contact emergency services directly.')+'</div><div class="layout"><section class="card"><h2>'+t('Новое обращение','Yangi murojaat','New request')+'</h2><div class="field"><label>'+t('Язык обращения','Murojaat tili','Request language')+'</label><div class="chips">'+Object.entries(langs).map(([k,n])=>'<button class="chip '+(draft.source===k?'active':'')+'" data-source="'+k+'">'+n+'</button>').join('')+'</div></div><div class="field"><label>'+t('Тема обращения','Murojaat mavzusi','Request topic')+'</label><div class="chips">'+p.topics.map((o,i)=>'<button class="chip '+(draft.topic===i?'active':'')+'" data-topic="'+i+'">'+esc(tr(o))+'</button>').join('')+'</div></div><div class="field"><label for="message">'+t('Ваше сообщение','Xabaringiz','Your message')+'</label><textarea id="message" maxlength="1000" placeholder="'+t('Напишите тестовое сообщение…','Sinov xabarini yozing…','Enter a test message…')+'">'+esc(draft.original)+'</textarea><div class="actions"><button id="voiceInput" class="btn outline">'+t('🎙 Голос → текст','🎙 Ovoz → matn','🎙 Voice to text')+'</button><button id="recordAudio" class="btn outline">'+t('● Записать аудио','● Audio yozish','● Record voice')+'</button><label class="btn outline file-label">'+t('Аудиофайл','Audio fayl','Audio file')+'<input id="audioFile" type="file" accept="audio/*"></label><button id="speakOriginal" class="btn outline">'+t('🔊 Озвучить','🔊 Ovoz berish','🔊 Read aloud')+'</button></div><div id="voiceStatus" role="status" class="voice-status">'+t('Разрешите микрофон. Если распознавание недоступно, отправьте запись до 15 секунд или аудиофайл.','Mikrofonga ruxsat bering. Ovoz tanilmasa, 15 soniyali yozuv yoki audio fayl yuboring.','Allow microphone access. If speech recognition is unavailable, send a recording up to 15 seconds or an audio file.')+'</div><div id="audioPreview">'+audioPreview()+'</div></div><div id="translation">'+translationBox()+'</div><p class="tiny translation-consent">'+t('Свободный текст отправляется внешнему переводчику (MyMemory или подключённый ИИ). Нажимая «Перевести» или «Отправить», вы разрешаете перевод тестового текста. Не вводите личную информацию.','Erkin matn tashqi tarjimon (MyMemory yoki ulangan AI) orqali tarjima qilinadi. Tarjima yoki yuborish tugmasi sinov matnini tarjima qilishga rozilikdir. Shaxsiy ma’lumot kiritmang.','Free text is sent to an external translator (MyMemory or connected AI). By translating or sending you permit translation of test text. Do not enter personal information.')+'</p><button id="translate" class="btn outline full" style="margin-bottom:10px">'+t('Перевести на узбекский','O‘zbekchaga tarjima qilish','Translate to Uzbek')+'</button><div class="field"><label for="room">'+t('Код демо-сессии','Demo sessiya kodi','Demo session code')+'</label><input id="room" maxlength="16" placeholder="'+t('Введите код сотрудника или сохраните свой','Xodim kodini kiriting yoki o‘zingiznikini saqlang','Enter staff code or keep your own')+'" value="'+esc(visitorCode)+'" autocomplete="off"><small>'+t('Сообщите этот код сотруднику для обмена сообщениями. Код даёт доступ к тестовой сессии — не публикуйте его вне демонстрации.','Xabar almashish uchun kodni xodimga bering. Kod sinov sessiyasiga kirish beradi.','Share this code with the staff desk to exchange messages. The code grants demo session access.')+'</small></div><button id="send" class="btn full">'+t('Отправить тестовое обращение','Sinov murojaatini yuborish','Send demo request')+'</button><div id="visitorResult">'+(draft.sentId?'<div class="dialog-result"><h3>✓ '+t('Обращение отправлено','Murojaat yuborildi','Request sent')+'</h3><div class="room-code">'+esc(visitorCode)+'</div><p>'+t('Ответ можно посмотреть в разделе «Мои обращения», даже после обновления страницы.','Javobni sahifa yangilangandan keyin ham «Murojaatlarim» bo‘limida ko‘ring.','Find the reply in My requests, even after reloading.')+'</p><div id="replybox"></div><button data-nav="inbox" class="btn full">'+t('Мои обращения','Murojaatlarim','My requests')+'</button></div>':'')+'</div></section><aside class="stack"><section class="card"><h2>'+t('Готовые фразы','Tayyor iboralar','Ready-to-use phrases')+'</h2><p class="tiny" style="margin-top:-5px">'+t('Подготовленные формулировки на трёх языках.','Uch tilda tayyor iboralar.','Prepared wording in three languages.')+'</p><div id="phrases" class="stack">'+phraseButtons(p)+'</div></section><section class="card"><h2>'+t('QR-паспорт','QR-pasport','QR pass')+'</h2><div style="display:flex;align-items:center;gap:14px"><img src="/qr/'+place+'.png" style="width:100px;border:1px solid var(--line);border-radius:10px" alt="QR"><div><p class="tiny">'+t('Отсканируйте, чтобы открыть эту страницу.','Ushbu sahifani ochish uchun skanerlang.','Scan to open this page.')+'</p><button class="chip" data-qr="'+place+'">'+t('Показать QR','QR ko‘rsatish','Show QR')+'</button></div></div></section><section class="card"><h3>'+t('Режим перевода','Tarjima rejimi','Translation mode')+'</h3><span class="badge '+(status.ai?'':'blue')+'">'+(status.ai?t('ИИ подключён','AI ulangan','AI connected'):t('Словарь + онлайн-перевод','Lug‘at + onlayn tarjima','Phrasebook + online translation'))+'</span><p class="tiny">'+t('Готовые фразы переводятся сразу. Свободный текст — через онлайн-сервис с дневным лимитом; при сбое сохраняется оригинал без вымышленного перевода.','Tayyor iboralar darhol tarjima qilinadi. Erkin matn kunlik limitli onlayn xizmat orqali; xatoda asliyat saqlanadi.','Prepared phrases translate immediately. Free text uses an online service with a daily quota; if unavailable the original is preserved.')+'</p></section></aside></div></main>'}
function phraseButtons(p){return [...p.phrases,...generic.slice(0,2)].map((o,i)=>'<button class="phrase" data-phrase="'+i+'">'+esc(o[draft.source])+'</button>').join('')}
function translationBox(){if(!draft.mode)return '';return '<div class="translate-box"><div class="label">'+t('Перевод для сотрудника','Xodim uchun tarjima','Translation for staff')+' · UZ</div><div class="preview-msg">'+esc(draft.translated||t('Перевод недоступен. Будет отправлен оригинал.','Tarjima mavjud emas. Asl matn yuboriladi.','Translation unavailable. Original will be sent.'))+'</div><small class="tiny">'+esc(modeLabel(draft.mode))+'</small>'+(draft.translated?'<button id="speakTranslated" class="chip" style="margin-top:8px">🔊 '+t('Озвучить','Ovoz berish','Read aloud')+'</button>':'')+'</div>'}
const modeLabel=m=>({dictionary:t('Готовая фраза из словаря','Lug‘atdagi tayyor ibora','Prepared phrasebook translation'),same:t('Исходный язык — узбекский','Asl til — o‘zbekcha','Already in Uzbek'),ai:t('Автоматический перевод · требует проверки','Avtomatik tarjima · tekshiruv kerak','AI translation · review required'),online:t('Онлайн-перевод MyMemory · требует проверки','MyMemory onlayn tarjimasi · tekshirish kerak','MyMemory online translation · review required'),voice:t('Голосовое сообщение · без автоматической расшифровки','Ovozli xabar · avtomatik matnsiz','Voice message · no automatic transcription'),browser:t('Перевод браузера · требует проверки','Brauzer tarjimasi · tekshiruv kerak','Browser translation · review required'),unavailable:t('Требуется переводчик','Tarjimon kerak','Interpreter required')})[m]||'';
function deskPage(){return '<main class="wrap"><div class="page-head"><span class="badge blue">'+t('Демо-оператор','Demo operator','Demo operator')+'</span><h1 style="margin-top:8px">'+t('Кабинет сотрудника','Xodim kabineti','Staff desk')+'</h1><p>'+t('Создайте код сессии, передайте его участникам и получайте обращения с разных телефонов.','Sessiya kodini yarating, ishtirokchilarga bering va turli telefonlardan murojaat oling.','Create a session code, share it with participants and receive requests from different phones.')+'</p></div><div class="notice">'+t('Демо-кабинет, не официальный доступ сотрудников. Только владелец аккаунта оператора может читать и отвечать в своей сессии; участники видят только свои обращения.','Demo kabinet rasmiy tizim emas. Sessiya egasi javob beradi, ishtirokchilar faqat o‘z murojaatlarini ko‘radi.','Demo desk, not an official staff system. Only the session owner can review and reply; participants see their own requests.')+'</div><section class="card" style="margin-bottom:18px"><h2>'+t('Демо-сессия','Demo sessiya','Demo session')+'</h2><div class="session"><input id="deskCode" maxlength="16" placeholder="SESSION CODE" value="'+esc(deskCode)+'"><button id="joinDesk" class="btn">'+t('Открыть','Ochish','Open')+'</button><button id="newDesk" class="btn outline">'+t('Новая сессия','Yangi sessiya','New session')+'</button><button id="shareDesk" class="btn outline">'+t('Скопировать код','Kodni nusxalash','Copy code')+'</button><button id="shareInvite" class="btn outline">'+t('Ссылка для участников','Ishtirokchi havolasi','Participant link')+'</button></div><div id="sessionInfo" style="margin-top:12px">'+sessionInfo()+'</div></section><div class="layout"><section class="card"><div class="sectionhead" style="align-items:center;margin-bottom:11px"><h2 style="margin:0">'+t('Входящие обращения','Kiruvchi murojaatlar','Incoming requests')+'</h2><button id="refresh" class="chip">'+t('Обновить','Yangilash','Refresh')+'</button></div><div id="counts"></div><div id="inbox" class="list"><div class="empty">'+t('Откройте сессию, чтобы увидеть обращения.','Murojaatlarni ko‘rish uchun sessiyani oching.','Open a session to see requests.')+'</div></div></section><section class="card"><h2>'+t('Обработка обращения','Murojaatni ko‘rib chiqish','Request details')+'</h2><div id="detail" class="empty">'+t('Выберите обращение из списка.','Ro‘yxatdan murojaatni tanlang.','Select a request from the list.')+'</div></section></div></main>'}
function sessionInfo(){return validRoom(deskCode)?'<div class="session"><span class="room-code">'+esc(deskCode)+'</span><span class="badge">'+t('Код сессии','Sessiya kodi','Session code')+'</span><button class="chip" id="deleteSession">'+t('Удалить обращения','Murojaatlarni o‘chirish','Delete requests')+'</button></div><p class="tiny">'+t('На телефоне откройте любое учреждение и введите этот код.','Telefonda muassasani oching va ushbu kodni kiriting.','On a phone, open any institution and enter this code.')+'</p>':'<p class="tiny">'+t('Создайте новую сессию или введите код, который показан у гражданина.','Yangi sessiya yarating yoki fuqaro ko‘rsatgan kodni kiriting.','Create a new session or enter a code shown to the citizen.')+'</p>'}
function render(){
 clearInterval(refreshTimer);chatStop();document.documentElement.lang=lang;document.documentElement.classList.toggle('high-contrast',contrast);document.documentElement.style.setProperty('--scale',large?'1.15':'1');
 $('#app').innerHTML=header()+choosePage()+footer();document.querySelectorAll('[data-qr]').forEach(el=>el.remove());if(view==='place'&&place==='tourist-police'){const field=$('#room')?.closest('.field');if(field){field.hidden=true;field.style.display='none';}}
 if(!isRegistered())return;
 if(view==='practice'){if(vpAvailable===null||vpHistory===null)vpLoad();return}
 if(view==='qr'){chatStart();return}
 if(view==='desk'){if(validRoom(deskCode))loadDesk();refreshTimer=setInterval(()=>{if(validRoom(deskCode))loadDesk(true)},4000)}
 if(view==='inbox'){loadCitizen();refreshTimer=setInterval(loadCitizen,3500)}else if(view!=='desk'){loadCitizen(true);refreshTimer=setInterval(()=>loadCitizen(true),8000)}
 if(view==='analytics'&&validRoom(deskCode)&&!analyticsResult)loadAnalytics();
}
const githubProject=location.origin==='https://kingofcoders1.github.io' ? location.pathname.match(/^\/(TillPass-AI|TilPassAII|TilPassAI)(?:\/|$)/)?.[1] : null;
const githubEdition=Boolean(githubProject);
const backendOrigin=githubEdition?'https://tilpass-ai.chalkyfly128.chatgpt.site':'';
const appBase=location.origin+(githubEdition?'/'+githubProject+'/':'/');
const sessionKey=path=>path.startsWith('/api/staff/')?'tilpass_gh_staff':'tilpass_gh_user';
// Supabase migration stage 1: fail closed for unmigrated endpoints.
const sb = window.supabase.createClient('https://haljduernqwntudzguik.supabase.co','sb_publishable_YDRiWxgQuL6ncgEdWoCDTw_EUh2jOjE',{auth:{storageKey:'tilpass-main-sb-v1'}});
let capHost=null,capId=null,capToken='',capBusy=false;
function mountCaptcha(){
 const form=document.querySelector('#localAuth,#staffForm');
 if(capHost && (!capHost.isConnected || !form?.contains(capHost))){if(capId!==null && window.turnstile)try{turnstile.remove(capId)}catch{} capHost=null;capId=null;capToken='';}
 if(!form || capHost || !window.turnstile)return;
 capHost=document.createElement('div');form.insertBefore(capHost,form.querySelector('button[type=submit],button'));
 const host=capHost;
 capId=turnstile.render(host,{sitekey:'0x4AAAAAAG_SFkG9hLwxINJx',callback:t=>{if(capHost===host)capToken=t},'expired-callback':()=>{if(capHost===host)capToken=''},'error-callback':()=>{if(capHost===host)capToken=''}});
}
new MutationObserver(mountCaptcha).observe(document.getElementById('app'),{childList:true,subtree:true});
window.addEventListener('load',mountCaptcha);setInterval(mountCaptcha,1000);
const unwrap=r=>{if(r.error)throw r.error;return r.data};
async function sbUser(){const {data,error}=await sb.auth.getUser();if(error||!data.user)return null;return data.user;}
async function sbRole(u){return unwrap(await sb.from('user_roles').select('role').eq('user_id',u.id).single()).role;}
async function sbProfile(u){const p=unwrap(await sb.from('profiles').select('full_name,country_code,language').eq('id',u.id).single());return {id:u.id,email:u.email,name:p.full_name,country:p.country_code,language:p.language};}
async function apiFetch(){throw Error('Endpoint not migrated in this test build');}
async function api(path,options){
 const url=new URL(path,location.origin), route=url.pathname, method=options?.method||'GET', b=options?.body?JSON.parse(options.body):{};
 if(route==='/api/health')return {status:'test'};
 if(['/api/auth/register','/api/auth/login','/api/staff/login'].includes(route)){
  if(!capToken||capBusy)throw Error('Complete CAPTCHA first');capBusy=true;
  try{const opts={captchaToken:capToken};let result;
   if(route.endsWith('/register')){opts.data={full_name:b.name,country_code:b.country,language:b.language};opts.emailRedirectTo=location.origin+'/auth-test.html';result=unwrap(await sb.auth.signUp({email:b.email,password:b.password,options:opts}));if(!result.session) return {pendingConfirmation:true};}
   else result=unwrap(await sb.auth.signInWithPassword({email:b.email||b.username,password:b.password,options:opts}));
   if(route==='/api/staff/login'&&!['staff','admin'].includes(await sbRole(result.user))){await sb.auth.signOut({scope:'local'});throw Error('Staff sign-in required');}return {authenticated:true};
  }finally{capBusy=false;capToken='';if(capId!==null&&window.turnstile)try{turnstile.reset(capId)}catch{}}
 }
 if(route==='/api/auth/logout'||route==='/api/staff/logout'){unwrap(await sb.auth.signOut({scope:'local'}));return {};}
 const u=await sbUser();
 if(route==='/api/me'){
  if(!u)return {authenticated:false,profile:null};
  if(method==='POST')unwrap(await sb.from('profiles').update({full_name:b.name,country_code:b.country,language:b.language}).eq('id',u.id));
  return {authenticated:true,email:u.email||'',emailVerified:Boolean(u.email_confirmed_at),profile:await sbProfile(u)};
 }
 if(route==='/api/staff/me')return {authenticated:!!u&&['staff','admin'].includes(await sbRole(u))};
 if(!u)throw Error('Authentication required');
 if(route.startsWith('/api/chat/')){
  const action=route.split('/').pop(), token=b.room||url.searchParams.get('room');
  const key=x=>'tilpass-room:'+u.id+':'+x;
  if(action==='create'){
   const r=unwrap(await sb.rpc('create_chat_room'));
   sessionStorage.setItem(key(r.token),r.room_id);return {room:r.token};
  }
  if(!roomValid(token))throw Error('Invalid invitation');
  let id=sessionStorage.getItem(key(token));
  if(action==='join'&&!id){id=unwrap(await sb.rpc('join_chat_room',{p_token:token}));sessionStorage.setItem(key(token),id);}
  if(!id)throw Error('Join the room first');
  const membership=unwrap(await sb.from('chat_members').select('room_id').eq('room_id',id).eq('user_id',u.id).maybeSingle());
  if(!membership)throw Error('Room access denied');
  if(action==='join'||action==='language')return {};
  if(action==='send'){
   const content=String(b.text||'').trim();if(!content||content.length>500)throw Error('Invalid message');
   unwrap(await sb.from('messages').insert({room_id:id,sender_id:u.id,content}));return {};
  }
  if(action==='read'){
   const rows=unwrap(await sb.from('messages').select('id,sender_id,content,created_at').eq('room_id',id).order('created_at',{ascending:false}).order('id',{ascending:false}).limit(100));
   return {language:chatLanguage,owner:false,messages:rows.reverse().map(m=>({id:m.id,mine:m.sender_id===u.id,name:m.sender_id===u.id?t('Вы','Siz','You'):t('Участник','Ishtirokchi','Participant'),body:m.content,language:chatLanguage}))};
  }
  throw Error('Chat operation not available');
 }
 throw Error('Endpoint not migrated in this test build');
}
function remoteAudio(path){return githubEdition?'<button class="chip" data-gh-audio="'+esc(path)+'">'+t('Загрузить аудио','Audioni yuklash','Load audio')+'</button>':'<audio controls preload="none" src="'+esc(path)+'"></audio>'}
document.addEventListener('click',async e=>{const b=e.target.closest('[data-gh-audio]');if(!b)return;b.disabled=true;try{const r=await apiFetch(b.dataset.ghAudio);if(!r.ok)throw Error('Audio unavailable');const blob=URL.createObjectURL(await r.blob()),audio=document.createElement('audio');audio.controls=true;audio.src=blob;audio.addEventListener('ended',()=>URL.revokeObjectURL(blob),{once:true});b.replaceWith(audio);audio.play().catch(()=>{})}catch{b.disabled=false;show(t('Аудио недоступно','Audio mavjud emas','Audio unavailable'))}});
function splitText(text){
 const enc=new TextEncoder();let out=[],part='';
 for(const word of text.split(/(\s+)/)){if(enc.encode(part+word).length>450&&part){out.push(part.trim());part=''}if(enc.encode(word).length>450){for(const c of word){if(enc.encode(part+c).length>450){out.push(part);part=''}part+=c}}else part+=word;}
 if(part.trim())out.push(part.trim());return out.filter(Boolean)
}
async function directTranslate(text,from,to){
 const pieces=[];
 for(const part of splitText(text)){
  const u=new URL('https://api.mymemory.translated.net/get');u.searchParams.set('q',part);u.searchParams.set('langpair',from+'|'+to);u.searchParams.set('mt','1');
  const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),8500);
  try{const r=await fetch(u,{signal:ctl.signal,credentials:'omit',referrerPolicy:'no-referrer'});if(!r.ok)throw Error('Translation unavailable');const j=await r.json();const out=String(j.responseData?.translatedText||'').trim();if(String(j.responseStatus)!=='200'||j.quotaFinished||!out||/MYMEMORY WARNING|INVALID LANGUAGE|PLEASE SELECT TWO DISTINCT LANGUAGES/i.test(out))throw Error('Translation quota exceeded');pieces.push(out.replace(/&#39;|&#x27;|&apos;/gi,"'").replace(/&quot;/g,'"').replace(/&amp;/g,'&'))}finally{clearTimeout(timer)}
 }
 return {text:pieces.join(' '),mode:'online'};
}
async function translate(text,from,to){
 if(from===to)return {text,mode:'same'};
 const found=phrasebook.find(p=>norm(p[from])===norm(text));if(found)return {text:found[to],mode:'dictionary'};
 if(status.ai){try{return await api('/api/translate',{method:'POST',body:JSON.stringify({text,from,to,consent:true})})}catch(e){}}
 try{return await directTranslate(text,from,to)}catch(e){}
 if('Translator'in window){try{const available=await Translator.availability({sourceLanguage:from,targetLanguage:to});if(available!=='unavailable'){const translator=await Translator.create({sourceLanguage:from,targetLanguage:to});return {text:await translator.translate(text),mode:'browser'}}}catch(e){}}
 try{return await api('/api/translate',{method:'POST',body:JSON.stringify({text,from,to,consent:true})})}catch(e){}
 return {text:'',mode:'unavailable'}
}
async function doTranslate(){
 if(!draft.original.trim()){show(t('Введите сообщение','Xabar kiriting','Enter a message'));return false}
 let b=$('#translate');if(b){b.disabled=true;b.textContent=t('Переводим…','Tarjima qilinmoqda…','Translating…')}
 const original=draft.original,source=draft.source;let r=await translate(original,source,'uz');if(original!==draft.original||source!==draft.source){if(b?.isConnected){b.disabled=false;b.textContent=t('Перевести на узбекский','O‘zbekchaga tarjima qilish','Translate to Uzbek')}return false;}
 draft.translated=r.text;draft.mode=r.mode;if(r.mode==='unavailable')show(t('Онлайн-перевод временно недоступен. Попробуйте готовую фразу.','Onlayn tarjima vaqtincha mavjud emas. Tayyor iborani tanlang.','Online translation unavailable. Try a prepared phrase.'));
 if($('#translation'))$('#translation').innerHTML=translationBox();
 if(b){b.disabled=false;b.textContent=t('Перевести на узбекский','O‘zbekchaga tarjima qilish','Translate to Uzbek')}
 return true;
}
function speech(text,l){if(!text.trim())return show(t('Нет текста для озвучивания','Ovoz berish uchun matn yo‘q','No text to read'));if(!('speechSynthesis'in window))return show(t('Озвучивание не поддерживается браузером','Brauzer ovozni qo‘llamaydi','Speech synthesis unavailable'));const u=new SpeechSynthesisUtterance(text);u.lang={en:'en-US',uz:'uz-UZ',ru:'ru-RU'}[l];const vs=speechSynthesis.getVoices().filter(v=>v.lang.toLowerCase().startsWith(l));if(vs[0])u.voice=vs[0];speechSynthesis.cancel();speechSynthesis.speak(u)}
function setVoiceStatus(msg){let el=$('#voiceStatus');if(el)el.textContent=msg}
function stopVoice(){try{recognition?.abort()}catch{}recognition=null;if(recording?.state==='recording')try{recording.stop()}catch{}clearTimeout(recordTimer)}
function voice(){
 const R=window.SpeechRecognition||window.webkitSpeechRecognition;
 if(recognition){try{recognition.stop()}catch{}recognition=null;return}
 if(!R){setVoiceStatus(t('Этот браузер не поддерживает преобразование речи в текст. Нажмите «Записать аудио».','Bu brauzer ovozni matnga aylantirmaydi. «Audio yozish» tugmasini bosing.','This browser does not support speech recognition. Use Record voice.'));return}
 if(!window.isSecureContext)return setVoiceStatus(t('Для микрофона необходимо HTTPS.','Mikrofon uchun HTTPS kerak.','Microphone requires HTTPS.'));
 const originalDraft=draft;
 try{
  let r=new R();recognition=r;r.lang={en:'en-US',uz:'uz-UZ',ru:'ru-RU'}[draft.source];r.interimResults=false;r.continuous=false;
  r.onstart=()=>{if($('#voiceInput'))$('#voiceInput').textContent=t('■ Остановить','■ To‘xtatish','■ Stop');setVoiceStatus(t('Слушаю… говорите разборчиво.','Tinglayapman… ravon gapiring.','Listening… speak clearly.'))};
  r.onresult=e=>{if(view!=='place'||draft!==originalDraft)return;draft.original=(draft.original?draft.original+' ':'')+Array.from(e.results).map(a=>a[0].transcript).join(' ');draft.original=draft.original.slice(0,1000);draft.mode='';draft.translated='';$('#message').value=draft.original;$('#translation').innerHTML='';setVoiceStatus(t('Речь распознана. Проверьте текст и переведите его.','Ovoz tanildi. Matnni tekshiring va tarjima qiling.','Speech recognized. Review the text and translate it.'))};
  r.onerror=e=>{let denied=['not-allowed','service-not-allowed','audio-capture'].includes(e.error);setVoiceStatus(denied?t('Микрофон заблокирован или не найден. Разрешите доступ через настройки сайта и попробуйте снова либо загрузите аудиофайл.','Mikrofon bloklangan. Sayt sozlamalarida ruxsat bering yoki audio yuklang.','Microphone blocked or missing. Allow microphone in site settings or upload an audio file.'):t('Распознавание недоступно ('+e.error+'). Используйте «Записать аудио» — сотрудник услышит запись.','Ovoz tanish mavjud emas. «Audio yozish» tugmasidan foydalaning.','Recognition unavailable ('+e.error+'). Use Record voice so staff can listen.'))};
  r.onend=()=>{if(recognition===r)recognition=null;if($('#voiceInput'))$('#voiceInput').textContent=t('🎙 Голос → текст','🎙 Ovoz → matn','🎙 Voice to text')};r.start();
 }catch(e){recognition=null;setVoiceStatus(t('Не удалось начать распознавание. Запишите аудио или загрузите файл.','Ovozni tanish boshlanmadi. Audio yozing yoki fayl yuklang.','Could not start recognition. Record or upload an audio file.'))}
}
function audioPreview(){if(!draft.audio)return '';return '<div class="audio-card"><strong>'+t('Аудиосообщение готово','Ovozli xabar tayyor','Voice message ready')+'</strong><audio controls preload="metadata" src="data:'+esc(draft.audio.mime)+';base64,'+draft.audio.data+'"></audio><button id="removeAudio" class="chip">'+t('Удалить запись','Yozuvni o‘chirish','Remove audio')+'</button><small>'+t('Сотрудник сможет прослушать запись; без расшифровки она не переводится автоматически.','Xodim yozuvni tinglaydi; matnga aylantirilmasa avtomatik tarjima qilinmaydi.','Staff can listen to the recording; without a transcript it does not translate automatically.')+'</small></div>'}
async function setAudioFile(blob){
 const mime=(blob.type||'').split(';')[0];if(!['audio/webm','audio/ogg','audio/mp4','audio/wav','audio/mpeg','audio/aac','audio/x-m4a'].includes(mime)||blob.size>410000){setVoiceStatus(t('Выберите аудиофайл до 400 КБ (MP3, WAV, M4A, OGG или WebM).','400 KB gacha audio faylni tanlang.','Choose an audio file up to 400 KB (MP3, WAV, M4A, OGG or WebM).'));return}
 let reader=new FileReader();reader.onload=()=>{if(view!=='place')return;draft.audio={mime,data:String(reader.result).split(',')[1]};$('#audioPreview').innerHTML=audioPreview();setVoiceStatus(t('Запись готова к отправке вместе с обращением.','Audio yuborishga tayyor.','Audio ready to send with your request.'))};reader.readAsDataURL(blob)
}
async function recordAudio(){
 if(recording?.state==='recording'){recording.stop();clearTimeout(recordTimer);return}
 if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder){setVoiceStatus(t('Запись не поддерживается. Загрузите аудиофайл с телефона.','Audio yozish mavjud emas. Telefondan audio yuklang.','Recording is unsupported. Upload an audio file.'));return}
 if(recognition)try{recognition.abort()}catch{}
 let stream;const originalDraft=draft;
 try{
  stream=await navigator.mediaDevices.getUserMedia({audio:true});if(view!=='place'||draft!==originalDraft){stream.getTracks().forEach(x=>x.stop());return}
  const type=['audio/webm;codecs=opus','audio/mp4','audio/ogg;codecs=opus'].find(x=>MediaRecorder.isTypeSupported(x));const r=new MediaRecorder(stream,type?{mimeType:type,audioBitsPerSecond:24000}:undefined);recording=r;let parts=[];
  r.ondataavailable=e=>{if(e.data.size)parts.push(e.data)};
  r.onstop=()=>{clearTimeout(recordTimer);stream.getTracks().forEach(x=>x.stop());if(recording===r)recording=null;if(view!=='place'||draft!==originalDraft)return;if($('#recordAudio')){$('#recordAudio').textContent=t('● Записать аудио','● Audio yozish','● Record voice');$('#recordAudio').classList.remove('recording')}if(parts.length)setAudioFile(new Blob(parts,{type:(r.mimeType||type||'audio/webm').split(';')[0]}));else setVoiceStatus(t('Запись пуста. Попробуйте снова.','Yozuv bo‘sh. Qayta urining.','Recording is empty. Try again.'))};
  r.onerror=()=>{stream.getTracks().forEach(x=>x.stop());recording=null;setVoiceStatus(t('Ошибка записи. Попробуйте загрузить файл.','Yozuvda xato. Audio fayl yuklang.','Recording error. Try uploading a file.'))};r.start();$('#recordAudio').textContent=t('■ Остановить запись','■ Yozuvni to‘xtatish','■ Stop recording');$('#recordAudio').classList.add('recording');setVoiceStatus(t('Идёт запись (до 15 секунд). Нажмите «Остановить запись».','Yozilmoqda (15 soniyagacha). To‘xtatish tugmasini bosing.','Recording (up to 15 seconds). Press Stop recording.'));recordTimer=setTimeout(()=>{if(r.state==='recording')r.stop()},15000);
 }catch(e){stream?.getTracks().forEach(x=>x.stop());recording=null;setVoiceStatus(t('Не удалось получить микрофон. Разрешите доступ в настройках браузера или загрузите аудиофайл.','Mikrofonga kirib bo‘lmadi. Ruxsat bering yoki audio yuklang.','Microphone access failed. Allow it in browser settings or upload an audio file.'))}
}
function audioPlayer(item){if(!item.audio_mime)return '';return remoteAudio('/api/audio?room='+encodeURIComponent(item.room)+'&id='+encodeURIComponent(item.id))}

async function send(){
 if(!draft.original.trim()&&!draft.audio)return show(t('Введите сообщение или добавьте аудио','Xabar yozing yoki audio qo‘shing','Type a message or add audio'));
 visitorCode=place==='tourist-police'?makeRoom():$('#room').value.trim().toUpperCase();
 if(!validRoom(visitorCode))return show(t('Код должен содержать от 8 до 16 латинских букв или цифр','Kod 8-16 harf yoki raqamdan iborat','Code must contain 8–16 letters or digits'));
 localStorage.setItem('tilpass_visitor',visitorCode);
 let b=$('#send');b.disabled=true;b.textContent=t('Отправляем…','Yuborilmoqda…','Sending…');
 try{if(draft.original.trim()&&!draft.mode)await doTranslate();const p=I[place];let data=await api('/api/requests',{method:'POST',body:JSON.stringify({room:visitorCode,institution:place,language:draft.source,topic:p.topics[draft.topic].uz,original:draft.original,translated:draft.translated,mode:draft.mode||'voice',priority:draft.priority,audio:draft.audio?{mime:draft.audio.mime,data:draft.audio.data}:null})});historyItems.unshift({id:data.id,room:data.room,created:data.created||Date.now(),place,seen:'',newReply:false});saveHistory();citizenId=data.id;navigate('inbox');show(t('Тестовое обращение отправлено','Sinov murojaati yuborildi','Demo request sent'))}catch(e){show(t('Не удалось отправить. Проверьте соединение.','Yuborilmadi. Ulanishni tekshiring.','Could not send. Check connection.'));b.disabled=false;b.textContent=t('Отправить тестовое обращение','Sinov murojaatini yuborish','Send demo request')}
}
async function checkReply(){if(!draft.sentId||view!=='place')return;try{const d=await api('/api/requests?room='+visitorCode),item=d.items.find(i=>i.id===draft.sentId);let box=$('#replybox');if(!box)return;if(item?.reply){box.innerHTML='<div class="ticket" style="margin-bottom:12px"><span class="badge">'+t('Ответ сотрудника','Xodim javobi','Staff reply')+'</span><p>'+esc(item.reply_translated||item.reply)+'</p>'+(item.reply_translated?'':'<p class="tiny">'+t('Оригинал ответа (перевод недоступен)','Asl javob (tarjima mavjud emas)','Original reply (translation unavailable)')+'</p>')+'<button class="chip" id="speakReply">'+t('🔊 Озвучить','🔊 Ovoz berish','🔊 Read aloud')+'</button></div>';$('#speakReply').onclick=()=>speech(item.reply_translated||item.reply,item.reply_translated?item.language:'uz')}else box.innerHTML='<p class="tiny">'+t('Пока ответа нет.','Hozircha javob yo‘q.','No reply yet.')+'</p>'}catch(e){if($('#replybox'))$('#replybox').textContent=t('Не удалось проверить ответ.','Javobni tekshirib bo‘lmadi.','Could not check reply.')}}
async function loadDesk(silent=false){if(!isRegistered()||!validRoom(deskCode)||view!=='desk')return;try{const d=await api('/api/requests?room='+deskCode);if(view!=='desk')return;items=d.items;renderInbox();if(activeId&&!silent)renderDetail()}catch(e){if(!silent&&$('#inbox'))$('#inbox').innerHTML='<div class="empty">'+t('Сервис хранения недоступен. Повторите попытку.','Saqlash xizmati mavjud emas. Qayta urinib ko‘ring.','Storage service unavailable. Try again.')+'</div>'}}
function statLabel(s){return s==='closed'?t('Закрыто','Yopilgan','Closed'):s==='answered'?t('Ответ отправлен','Javob yuborildi','Answered'):t('Новое','Yangi','New')}
function renderInbox(){if(!$('#inbox'))return;$('#counts').innerHTML='<div class="desk-summary"><div><strong>'+items.length+'</strong><small>'+t('Всего','Jami','Total')+'</small></div><div><strong>'+items.filter(x=>x.status==='new').length+'</strong><small>'+t('Новые','Yangi','New')+'</small></div><div><strong>'+items.filter(x=>x.status!=='new').length+'</strong><small>'+t('Обработаны','Ko‘rib chiqilgan','Handled')+'</small></div></div>';$('#inbox').innerHTML=items.length?items.map(x=>'<button class="ticket '+(activeId===x.id?'active':'')+'" data-ticket="'+esc(x.id)+'" style="text-align:left;color:inherit"><div class="ticket-meta"><span class="badge '+(x.status==='new'?'blue':'')+'">'+statLabel(x.status)+'</span><span class="tiny">'+esc(new Date(x.created).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'}))+'</span></div><h3>'+(x.priority==='urgent'?'<span class="badge warn">SOS · DEMO</span> ':'')+esc(tr(I[x.institution]?.title))+'</h3><div class="tiny">'+esc(x.topic)+' · '+esc(langs[x.language])+'</div><p>'+esc(x.translated||x.original)+'</p></button>').join(''):'<div class="empty">'+t('Пока обращений нет. Отправьте тестовое сообщение с телефона.','Hozircha murojaat yo‘q. Telefonda sinov xabarini yuboring.','No requests yet. Send a demo message from a phone.')+'</div>'}
function renderDetail(){const x=items.find(i=>i.id===activeId);if(!x||!$('#detail'))return;$('#detail').className='';$('#detail').innerHTML='<div class="tiny">'+esc(tr(I[x.institution]?.title))+' · '+esc(langs[x.language])+'</div><div class="field" style="margin-top:15px"><div class="label">'+t('Оригинал','Asl matn','Original')+'</div><div class="ticket"><p>'+esc(x.original||t('Голосовое сообщение','Ovozli xabar','Voice message'))+'</p>'+audioPlayer(x)+'</div></div><div class="field"><div class="label">'+t('Перевод на узбекский','O‘zbekcha tarjima','Uzbek translation')+'</div><div class="translate-box"><p class="preview-msg">'+esc(x.translated||t('Требуется переводчик','Tarjimon kerak','Interpreter required'))+'</p><small class="tiny">'+esc(modeLabel(x.mode))+'</small></div></div><div class="field"><label for="replyText">'+t('Ответ на узбекском','O‘zbekcha javob','Reply in Uzbek')+'</label><textarea id="replyText" maxlength="1000">'+esc(x.reply||'')+'</textarea><p class="tiny">'+t('Свободный текст передаётся внешнему переводчику при отправке. Только тестовые данные.','Erkin matn yuborishda tashqi tarjimonga uzatiladi. Faqat sinov ma’lumotlari.','Free text is sent to an external translator when sending. Demo data only.')+'</p><div class="stack">'+replies.map((r,i)=>'<button class="phrase" data-reply="'+i+'">'+esc(r.uz)+'</button>').join('')+'</div></div><div class="actions"><button class="btn" id="sendReply">'+t('Отправить ответ','Javob yuborish','Send reply')+'</button><button class="btn outline" id="closeTicket">'+t('Закрыть обращение','Murojaatni yopish','Close request')+'</button></div><div id="replyTranslation"></div>'}
async function reply(close=false){let x=items.find(i=>i.id===activeId);if(!x)return;let original=$('#replyText').value.trim();if(!original&&!close)return show(t('Введите ответ','Javobni kiriting','Enter a reply'));let b=$('#sendReply');b.disabled=true;try{let result=original?await translate(original,'uz',x.language):{text:'',mode:'unavailable'};await api('/api/requests',{method:'PATCH',body:JSON.stringify({id:x.id,room:deskCode,reply:original,reply_translated:result.text,status:close?'closed':'answered'})});await loadDesk();show(t('Обращение обновлено','Murojaat yangilandi','Request updated'));if($('#replyTranslation')&&original)$('#replyTranslation').innerHTML='<div class="translate-box" style="margin-top:12px">'+esc(result.text||t('Отправлен оригинал без перевода','Asl matn tarjimasiz yuborildi','Original sent without translation'))+'</div>'}catch(e){show(t('Ошибка отправки','Yuborishda xato','Send failed'))}finally{b.disabled=false}}
function openQR(id){const p=I[id];const overlay=document.createElement('div');overlay.className='overlay';overlay.innerHTML='<div class="modal" role="dialog" aria-modal="true" aria-label="QR"><button class="close" data-close="1" aria-label="Close">×</button><span class="badge blue">'+t('QR-паспорт','QR-pasport','QR pass')+'</span><h2>'+esc(tr(p.title))+'</h2><p>'+t('Сканируйте камерой телефона, чтобы открыть страницу сервиса.','Xizmat sahifasini ochish uchun telefon kamerasi bilan skanerlang.','Scan using your phone camera to open the service page.')+'</p><img src="/qr/'+id+'.png" alt="QR"><div><a class="btn" href="/qr/'+id+'.png" download="TILPASS-'+id+'.png">'+t('Скачать QR','QR yuklab olish','Download QR')+'</a><button class="btn outline" data-copyplace="'+id+'">'+t('Копировать ссылку','Havolani nusxalash','Copy link')+'</button></div><button class="btn outline full" data-place="'+id+'">'+t('Открыть сервис','Xizmatni ochish','Open service')+'</button></div>';document.body.append(overlay);overlay.querySelector('.close').focus()}
async function copy(s){try{await navigator.clipboard.writeText(s);show(t('Скопировано','Nusxalandi','Copied'))}catch(e){prompt(t('Скопируйте текст','Matnni nusxalang','Copy text'),s)}}
async function setDesk(v){const next=v.toUpperCase().trim();if(!validRoom(next))return show(t('Проверьте код сессии','Sessiya kodini tekshiring','Check session code'));try{await api('/api/desk/join',{method:'POST',body:JSON.stringify({room:next})});deskCode=next;activeId=null;items=[];analyticsResult=null;render()}catch(e){show(t('Сессия принадлежит другому аккаунту или недоступна','Sessiya boshqa akkauntga tegishli yoki mavjud emas','Session belongs to another account or is unavailable'))}}
document.addEventListener('click',async e=>{
 const b=e.target.closest('button,a');if(!b)return;
 if(b.dataset.nav){e.preventDefault();document.querySelector('.overlay')?.remove();if(b.dataset.nav==='institutions'){if(view!=='home')navigate('home');setTimeout(()=>$('#institutions')?.scrollIntoView({behavior:'smooth'}),80)}else navigate(b.dataset.nav);return}
 if(b.dataset.place){document.querySelector('.overlay')?.remove();navigate('place',b.dataset.place);return}
 if(b.dataset.qr){navigate('qr');return}if(b.dataset.close){b.closest('.overlay').remove();return}
 if(b.dataset.copyplace){copy(appBase+'?place='+b.dataset.copyplace);return}
 if(b.dataset.source){stopVoice();draft.source=b.dataset.source;draft.mode='';draft.translated='';render();return}
 if(b.dataset.topic!==undefined){draft.topic=Number(b.dataset.topic);document.querySelectorAll('[data-topic]').forEach(x=>x.classList.toggle('active',Number(x.dataset.topic)===draft.topic));return}
 if(b.dataset.phrase!==undefined){const p=I[place],o=[...p.phrases,...generic.slice(0,2)][Number(b.dataset.phrase)];draft.original=o[draft.source];draft.translated=o.uz;draft.mode=draft.source==='uz'?'same':'dictionary';$('#message').value=draft.original;$('#translation').innerHTML=translationBox();return}
 if(b.dataset.citizen){citizenId=b.dataset.citizen;markCitizenSeen();renderCitizen();return}
 if(b.dataset.receipt){const h=historyItems.find(x=>x.id===b.dataset.receipt);if(h)copy(receiptLink(h));return}
 if(b.dataset.citizenspeak){const x=citizenItems.find(y=>y.id===b.dataset.citizenspeak);if(x)speech(x.reply_translated||x.reply,x.reply_translated?x.language:'uz');return}
 if(b.dataset.ticket){activeId=b.dataset.ticket;renderInbox();renderDetail();return}
 if(b.dataset.reply!==undefined){$('#replyText').value=replies[Number(b.dataset.reply)].uz;return}
 const id=b.id;
 if(id==='fontSize'){large=!large;localStorage.setItem('tilpass_large',large?'1':'0');render()}
 else if(id==='contrast'){contrast=!contrast;localStorage.setItem('tilpass_contrast',contrast?'1':'0');render()}
 else if(id==='translate')await doTranslate();
 else if(id==='send')await send();
 else if(id==='voiceInput')voice();
 else if(id==='recordAudio')await recordAudio();
 else if(id==='removeAudio'){draft.audio=null;$('#audioPreview').innerHTML=audioPreview()}
 else if(id==='refreshCitizen')await loadCitizen();
 else if(id==='restoreReceipt'){const value=$('#receiptInput').value.trim();try{const link=new URL(value,location.origin);if(![location.origin,'https://tilpass-ai.chalkyfly128.chatgpt.site','https://kingofcoders1.github.io'].includes(link.origin)||!restoreTicket(link.searchParams.get('ticket'),(link.searchParams.get('room')||'').toUpperCase()))throw Error();citizenId=link.searchParams.get('ticket');$('#receiptInput').value='';await loadCitizen();show(t('Обращение восстановлено','Murojaat tiklandi','Request restored'))}catch{show(t('Вставьте действительную ссылку обращения','Murojaat havolasini kiriting','Paste a valid request link'))}}
 else if(id==='shareInvite'){if(validRoom(deskCode))copy(appBase+'?room='+deskCode);else show(t('Создайте сессию','Sessiya yarating','Create a session'))}
 else if(id==='speakOriginal')speech(draft.original,draft.source);
 else if(id==='speakTranslated')speech(draft.translated,'uz');
 else if(id==='checkReply')await checkReply();
 else if(id==='newDesk')setDesk(makeRoom());
 else if(id==='joinDesk')setDesk($('#deskCode').value);
 else if(id==='shareDesk'){if(validRoom(deskCode))copy(deskCode);else show(t('Создайте сессию','Sessiya yarating','Create a session'))}
 else if(id==='refresh')await loadDesk();
 else if(id==='sendReply')await reply(false);
 else if(id==='closeTicket')await reply(true);
 else if(id==='deleteSession'&&confirm(t('Удалить все тестовые обращения этой сессии?','Ushbu sessiyadagi barcha sinov murojaatlarini o‘chirish kerakmi?','Delete all demo requests in this session?'))){try{await api('/api/requests?room='+deskCode,{method:'DELETE'});activeId=null;items=[];render()}catch(e){show(t('Ошибка удаления','O‘chirishda xato','Delete failed'))}}
});
document.addEventListener('input',e=>{if(e.target.id==='catalogSearch')filterCatalog();if(e.target.id==='message'){draft.original=e.target.value;draft.mode='';draft.translated='';$('#translation').innerHTML=''}if(e.target.id==='room'){visitorCode=e.target.value.toUpperCase().trim()}})
document.addEventListener('change',e=>{if(e.target.id==='categoryFilter')filterCatalog();if(e.target.id==='audioFile'&&e.target.files[0])setAudioFile(e.target.files[0]);if(e.target.id==='lang'){const previous=lang;lang=e.target.value;if(view==='practice')vpStop();localStorage.setItem('tilpass_lang',lang);if(!draft.original||draft.source===previous)draft.source=lang;if(isRegistered()){account.profile.language=lang;api('/api/me',{method:'POST',body:JSON.stringify({name:account.profile.name,language:lang,country:account.profile.country})}).catch(()=>{})}render()}});
document.addEventListener('keydown',e=>{if(e.key==='Escape')document.querySelector('.overlay')?.remove();if(e.key==='Enter'&&e.target.id==='deskCode')setDesk(e.target.value)});
document.addEventListener('click',e=>{if(e.target.classList.contains('overlay'))e.target.remove()});
function filterCatalog(){const q=($('#catalogSearch')?.value||'').trim().toLowerCase(),c=$('#categoryFilter')?.value;const result=Object.entries(I).filter(([id,p])=>(!c||tr(p.category)===c)&&(!q||[id,...Object.values(p.title),...Object.values(p.category)].join(' ').toLowerCase().includes(q)));if($('#placeCards'))$('#placeCards').innerHTML=result.length?result.map(([id,p])=>placeCard(id,p)).join(''):'<div class="empty">'+t('Нет результатов','Natija yo‘q','No results')+'</div>'}
function receiptLink(h){return appBase+'?view=inbox&room='+encodeURIComponent(h.room)+'&ticket='+encodeURIComponent(h.id)}
function citizenPage(){return '<main class="wrap"><div class="page-head"><div class="sectionhead"><div><span class="badge blue">'+t('Личный раздел','Shaxsiy bo‘lim','Your inbox')+'</span><h1 style="margin-top:9px">'+t('Мои обращения','Murojaatlarim','My requests')+'</h1><p>'+t('Все отправленные обращения и ответы сотрудников. История сохраняется в аккаунте.','Barcha murojaatlar va xodim javoblari. Tarix akkauntingizda saqlanadi.','All sent requests and staff replies. Your history is saved in your account.')+'</p></div><button id="refreshCitizen" class="btn outline">'+t('Обновить','Yangilash','Refresh')+'</button></div></div><div class="notice safe">'+t('Обновление каждые несколько секунд. Ответы доступны до 7 дней. Скопируйте личную ссылку обращения, чтобы открыть его на другом устройстве.','Har bir necha soniyada yangilanadi. Javoblar 7 kungacha mavjud. Boshqa qurilmada ochish uchun shaxsiy havolani nusxalang.','Updates every few seconds. Replies available for up to 7 days. Copy a private request link to reopen on another device.')+'</div><div class="layout"><section class="card"><div class="sectionhead"><h2 style="margin:0">'+t('История','Tarix','History')+'</h2><button class="chip" data-nav="institutions">'+t('Новое обращение','Yangi murojaat','New request')+'</button></div><div id="citizenList" class="list"><div class="empty">'+t('Загрузка…','Yuklanmoqda…','Loading…')+'</div></div></section><section class="card"><h2>'+t('Сообщения','Xabarlar','Messages')+'</h2><div id="citizenDetail" class="empty">'+t('Выберите обращение','Murojaatni tanlang','Select a request')+'</div></section></div><section class="card restore-card"><h2>'+t('Открыть обращение по личной ссылке','Murojaatni shaxsiy havola orqali ochish','Open a request using its private link')+'</h2><div class="session"><input id="receiptInput" type="text" placeholder="https://…"><button id="restoreReceipt" class="btn">'+t('Открыть','Ochish','Open')+'</button></div><p class="tiny">'+t('Ссылка открывает ваше обращение после входа в тот же аккаунт.','Havola o‘sha akkauntga kirgandan keyin murojaatni ochadi.','The link opens your request after signing in with the same account.')+'</p></section></main>'}
function markCitizenSeen(){const item=citizenItems.find(x=>x.id===citizenId),h=historyItems.find(x=>x.id===citizenId);if(item&&h){h.seen=item.reply_translated||item.reply||'';h.newReply=false;saveHistory();updateUnread()}}
function updateUnread(){const b=$('#unreadMark');if(b){b.textContent=unread();b.hidden=!unread()}}
async function loadCitizen(silent=false){
 if(!isRegistered()||historyLoading)return;historyLoading=true;
 try{
  const data=await api('/api/my-requests'),old=new Map(historyItems.map(h=>[h.id,h]));
  citizenItems=(data.items||[]).sort((a,b)=>b.created-a.created);
  historyItems=citizenItems.map(item=>{const h=old.get(item.id)||{id:item.id,room:item.room,seen:''};return {...h,place:item.institution,created:item.created,newReply:!!(item.reply||item.reply_translated)&&(item.reply_translated||item.reply)!==h.seen}});
  historyMessage='';
  if(view==='inbox'){if(!citizenId||!citizenItems.some(x=>x.id===citizenId))citizenId=citizenItems[0]?.id||null;markCitizenSeen();renderCitizen()}updateUnread();
 }catch(e){historyMessage=t('Не удалось получить ответы. Повторите обновление.','Javoblar olinmadi. Qayta yangilang.','Could not load replies. Try refreshing.');if(view==='inbox')renderCitizen()}finally{historyLoading=false}
}
function citizenStatus(x){return x.status==='closed'?t('Закрыто','Yopilgan','Closed'):x.reply||x.reply_translated?t('Ответ получен','Javob olindi','Reply received'):t('Ожидает ответа','Javob kutilmoqda','Waiting for reply')}
function renderCitizen(){
 if(view!=='inbox'||!$('#citizenList'))return;
 const list=$('#citizenList'),detail=$('#citizenDetail');
 list.innerHTML=(historyMessage?'<div class="notice">'+esc(historyMessage)+'</div>':'')+(citizenItems.length?citizenItems.map(x=>'<button class="ticket '+(citizenId===x.id?'active':'')+'" data-citizen="'+esc(x.id)+'" style="text-align:left;color:inherit"><div class="ticket-meta"><span class="badge '+(x.reply||x.reply_translated?'':'blue')+'">'+citizenStatus(x)+'</span><span class="tiny">'+esc(new Date(x.created).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'}))+'</span></div><h3>'+esc(tr(I[x.institution]?.title)||x.institution)+'</h3><p>'+esc(x.original||t('Голосовое сообщение','Ovozli xabar','Voice message'))+'</p></button>').join(''):'<div class="empty">'+t('Нет активных обращений. Отправьте тестовое сообщение или откройте личную ссылку.','Faol murojaat yo‘q. Sinov murojaati yuboring yoki shaxsiy havolani oching.','No active requests. Send a test message or open a private request link.')+'</div>');
 const expired=historyItems.length-citizenItems.length;if(expired>0)list.innerHTML+='<p class="tiny">'+t('Некоторые старые обращения истекли или были удалены.','Ba’zi eski murojaatlar muddati tugagan yoki o‘chirilgan.','Some older requests have expired or were deleted.')+'</p>';
 const x=citizenItems.find(v=>v.id===citizenId);if(!x){detail.className='empty';detail.textContent=t('Здесь появится ответ сотрудника.','Xodim javobi shu yerda ko‘rinadi.','Staff replies will appear here.');return}
 const markup='<div class="ticket-meta"><span class="badge">'+citizenStatus(x)+'</span><span class="tiny">'+esc(langs[x.language])+'</span></div><h3 style="margin:12px 0">'+esc(tr(I[x.institution]?.title)||x.institution)+'</h3><div class="message-thread"><div class="chat-bubble outgoing"><small>'+t('Вы','Siz','You')+'</small><p>'+esc(x.original||t('Голосовое сообщение','Ovozli xabar','Voice message'))+'</p>'+audioPlayer(x)+'</div><div class="chat-bubble incoming"><small>'+t('Сотрудник','Xodim','Staff')+'</small>'+(x.reply||x.reply_translated?'<p>'+esc(x.reply_translated||x.reply)+'</p>'+(x.reply_translated&&x.reply!==x.reply_translated?'<details><summary>'+t('Оригинал (UZ)','Asl matn (UZ)','Original (UZ)')+'</summary><p>'+esc(x.reply)+'</p></details>':(!x.reply_translated?'<small>'+t('Ответ на узбекском · перевод недоступен','O‘zbekcha javob · tarjima mavjud emas','Uzbek reply · translation unavailable')+'</small>':''))+'<button class="chip" data-citizenspeak="'+esc(x.id)+'">🔊 '+t('Озвучить','Ovoz berish','Read aloud')+'</button>':'<p class="subtle">'+t('Пока ответа нет. Вы можете закрыть вкладку и вернуться позже.','Hozircha javob yo‘q. Keyin qaytishingiz mumkin.','No reply yet. You can close the tab and return later.')+'</p>')+'</div></div><div class="field" style="margin-top:14px"><span class="label">'+t('Код демо-сессии','Demo sessiya kodi','Demo session code')+'</span><span class="room-code">'+esc(x.room)+'</span></div><button class="btn outline full" data-receipt="'+esc(x.id)+'">'+t('Скопировать личную ссылку','Shaxsiy havolani nusxalash','Copy private request link')+'</button>';
 // Replacing the detail on every poll would interrupt audio playback.
 if(detail.dataset.signature!==markup){detail.className='';detail.innerHTML=markup;detail.dataset.signature=markup}
}

// Account-backed TILPASS 3.0 experience. Auth is handled by the hosting platform.
let account={loading:true,authenticated:false,profile:null,offline:false},liveFrom='en',liveTo='uz',liveLog=[],liveBusy=false,liveInput='',liveSpeech=null,offlineFrom='en',offlineTo='uz',offlineQuery='',guideResult=null,sosType=0,sosLocation='',analyticsResult=null;
const publicViews=new Set(['offline','sos','heritage','laws','traditions']);
const routeViews=new Set(['home','place','desk','qr','inbox','tools','profile','live','offline','guide','sos','analytics','heritage','laws','traditions','practice']);
function readView(u){const p=u.searchParams.get('place');return Object.hasOwn(I,p)?'place':routeViews.has(u.searchParams.get('view'))?u.searchParams.get('view'):'home'}
const currentReturn=()=>location.pathname+location.search;
let authMode='login';
const isRegistered=()=>account.authenticated&&!!account.profile?.country;
function authPage(){
 const p=place&&I[place],title=p?tr(p.title):t('Добро пожаловать в TILPASS AI','TILPASS AI’ga xush kelibsiz','Welcome to TILPASS AI');
 return '<main class="wrap auth-main"><div class="auth-shell"><section class="auth-visual"><span class="auth-mark">'+logo()+'</span><div><span class="pill"><span class="dot"></span>'+t('Одна платформа · много языков','Bitta platforma · ko‘plab tillar','One platform · many languages')+'</span><h1>'+t('Ваш язык.<br>Ваш голос.<br><em>Ваша безопасность.</em>','Sizning tilingiz.<br>Sizning ovozingiz.<br><em>Sizning xavfsizligingiz.</em>','Your language.<br>Your voice.<br><em>Your safety.</em>')+'</h1><p>'+t('Общайтесь с учреждениями без языковых барьеров.','Muassasalar bilan til to‘siqlarisiz muloqot qiling.','Connect with public institutions without language barriers.')+'</p></div><div class="auth-benefits"><span>✓ '+t('Личный кабинет','Shaxsiy kabinet','Personal account')+'</span><span>✓ '+t('Общение по QR','QR orqali muloqot','QR communication')+'</span><span>✓ '+t('3 языка','3 til','3 languages')+'</span></div></section><section class="auth-panel"><span class="badge blue">TILPASS 3.0</span><h2>'+esc(title)+'</h2><p>'+t('Войдите или зарегистрируйтесь, чтобы сохранить профиль, историю обращений и ответы на любом устройстве.','Profilingiz, murojaatlar tarixi va javoblarni barcha qurilmalarda saqlash uchun kiring yoki ro‘yxatdan o‘ting.','Sign in or create an account to keep your profile, requests and replies on any device.')+'</p>'+(account.loading?'<div class="empty">'+t('Проверяем вход…','Kirish tekshirilmoqda…','Checking sign-in…')+'</div>':authForm())+'<p class="tiny">'+t('Введите пароль для TILPASS, а не пароль от почты. Подтверждение почты и восстановление пока недоступны.','Gmail parolingizni emas, TILPASS uchun yangi alohida parolni kiriting. Emailni tasdiqlash va parolni tiklash hozircha mavjud emas.','Use a password for TILPASS, not your email password. Email verification and password recovery are not yet available.')+'</p><div class="auth-public"><button class="btn outline full" data-nav="heritage">'+t('Исторические памятники','Tarixiy obidalar','Historical monuments')+'</button><button class="btn outline full" data-nav="laws">'+t('Общественный порядок и штрафы','Jamoat tartibi va jarimalar','Public order and fines')+'</button><button class="btn outline full" data-nav="traditions">'+t('Регионы и традиции','Hududlar va urf-odatlar','Regions and customs')+'</button><button class="btn outline full" data-nav="offline">'+t('Офлайн-разговорник','Oflayn so‘zlashgich','Offline phrasebook')+'</button><button class="btn outline full" data-nav="qr">'+t('Общение','Muloqot','Communication')+'</button><button class="btn outline full" data-nav="sos">'+t('Помощь в Узбекистане','O‘zbekistonda yordam','Help in Uzbekistan')+'</button></div><div class="notice">'+t('Демонстрационная платформа для хакатона, не официальный сервис экстренных служб.','Xakaton uchun demo platforma, rasmiy tezkor xizmat emas.','Independent hackathon demo, not an official emergency service.')+'</div></section></div></main>'
}
function profilePage(onboard=false){
 const p=account.profile;
 return '<main class="wrap"><div class="page-head"><span class="badge blue">'+(onboard?t('Первый вход','Birinchi kirish','First sign-in'):t('Мой аккаунт','Mening akkauntim','My account'))+'</span><h1 style="margin-top:8px">'+(onboard?t('Создайте свой профиль','Profilingizni yarating','Create your profile'):t('Ваш профиль','Profilingiz','Your profile'))+'</h1><p>'+t('Ваш профиль и обращения привязаны к аккаунту, а не к устройству.','Profil va murojaatlaringiz qurilmaga emas, akkauntingizga bog‘lanadi.','Your profile and requests are linked to your account, not to your device.')+'</p></div><div class="layout"><section class="card"><h2>'+t('Персональные настройки','Shaxsiy sozlamalar','Personal preferences')+'</h2><form id="profileForm"><div class="field"><label for="profileEmail">Email</label><input id="profileEmail" type="email" readonly value="'+esc(account.email||'')+'"></div><div class="field"><label for="profileName">'+t('Ф.И.О.','F.I.Sh.','Full name')+'</label><input id="profileName" maxlength="60" minlength="2" required placeholder="'+t('Например: Aziz','Masalan: Aziz','For example: Aziz')+'" value="'+esc(p?.name||'')+'"></div><div class="field"><label for="profileLang">'+t('Предпочтительный язык','Afzal til','Preferred language')+'</label>'+langSelect('profileLang',p?.language||lang)+'</div><div class="field"><label for="profileCountry">'+t('Страна','Davlat','Country')+'</label><select id="profileCountry" class="formselect" required>'+countryOptions(p?.country)+'</select></div><button class="btn full" type="submit">'+(onboard?t('Создать аккаунт','Akkaunt yaratish','Create account'):t('Сохранить профиль','Profilni saqlash','Save profile'))+'</button></form></section><aside class="card"><div class="profile-avatar">'+esc((p?.name||'T').slice(0,1).toUpperCase())+'</div><h2>'+esc(p?.name||t('Новый пользователь','Yangi foydalanuvchi','New user'))+'</h2><p class="subtle">'+(account.emailVerified?t('Личный аккаунт TILPASS. Email подтверждён.','TILPASS shaxsiy akkaunti. Email tasdiqlangan.','Your TILPASS account. Email verified.') : t('Личный аккаунт TILPASS. Email пока не подтверждён.','TILPASS shaxsiy akkaunti. Email hali tasdiqlanmagan.','Your TILPASS account. Email is not yet verified.'))+'</p><div class="notice safe">'+t('Демо-обращения хранятся до 7 дней и не являются официальными обращениями.','Demo murojaatlar 7 kungacha saqlanadi va rasmiy murojaat emas.','Demo requests are available for up to 7 days and are not official submissions.')+'</div><button class="btn outline full" id="localSignOut" type="button">'+t('Выйти из аккаунта','Akkauntdan chiqish','Sign out')+'</button></aside></div></main>'
}
function langSelect(id,value){return '<select class="formselect" id="'+id+'">'+Object.entries(langs).map(([k,n])=>'<option value="'+k+'" '+(k===value?'selected':'')+'>'+n+'</option>').join('')+'</select>'}
const moduleList=()=>[
 {v:'heritage',icon:'▥',name:t('Исторические памятники','Tarixiy obidalar','Historical monuments'),desc:t('Фото, адреса и карта памятников Узбекистана.','O‘zbekiston obidalari, rasmlar, manzillar va xarita.','Photos, addresses and maps of Uzbekistan’s heritage sites.'),color:'teal'},
 {v:'laws',icon:'§',name:t('Общественный порядок','Jamoat tartibi va qonunlar','Public order and laws'),desc:t('Правила, статьи и административные штрафы.','Qoidalar, moddalar va ma’muriy jarimalar.','Rules, legal articles and administrative fines.'),color:'blue'},
 {v:'traditions',icon:'◈',name:t('Регионы и традиции','Hududlar va urf-odatlar','Regions and customs'),desc:t('Традиции всех 14 регионов Узбекистана.','O‘zbekistonning barcha 14 hududi urf-odatlari.','Customs across all 14 regions of Uzbekistan.'),color:'violet'},
 {v:'live',icon:'文',name:t('Live Translator','Jonli tarjimon','Live Translator'),desc:t('Диалог на разных языках, голос и озвучивание.','Turli tillarda suhbat, ovoz va tinglash.','Two-way conversation with voice and read-aloud.'),color:'teal'},
 {v:'sos',icon:'SOS',name:t('Smart SOS','Smart SOS','Smart SOS'),desc:t('Экстренные контакты и приоритетная тестовая заявка.','Tezkor kontaktlar va ustuvor demo murojaat.','Emergency contacts and priority demo requests.'),color:'danger'},
 {v:'offline',icon:'▤',name:t('Offline Mode','Oflayn rejim','Offline Mode'),desc:t('Ключевые фразы даже без сети после первой загрузки.','Birinchi yuklashdan keyin internetsiz iboralar.','Essential phrases even offline after the first visit.'),color:'blue'},
 {v:'guide',icon:'◎',name:t('Smart Guide','Aqlli gid','Smart Guide'),desc:t('Подберите нужное учреждение и фразы.','Kerakli muassasa va iboralarni toping.','Find the right institution and relevant phrases.'),color:'violet'},
 {v:'analytics',icon:'▥',name:t('Smart Analytics','Aqlli tahlil','Smart Analytics'),desc:t('Статистика реальных демо-обращений вашей сессии.','Sessiyangizdagi demo murojaatlar statistikasi.','Actual demo request statistics for your session.'),color:'teal'},
 {v:'qr',icon:'QR',name:t('Общение','Muloqot','Communication'),desc:t('QR-комната для 2–3 участников с переводом.','2–3 ishtirokchili avtomatik tarjimali QR xona.','A QR room for 2–3 participants with translation.'),color:'blue'},
];
function toolCards(){return '<div class="tool-grid">'+moduleList().map(m=>'<button class="card tool-card" data-nav="'+m.v+'"><div class="module-icon '+m.color+'">'+m.icon+'</div><h3>'+esc(m.name)+'</h3><p>'+esc(m.desc)+'</p><span class="tool-open">'+t('Открыть','Ochish','Open')+'</span></button>').join('')+'</div>'}
function featuresHome(){return '<section class="section"><div class="sectionhead"><div><h2>'+t('Инструменты TILPASS','TILPASS vositalari','TILPASS toolkit')+'</h2><p>'+t('Цифровая помощь для безопасного и доступного общения.','Xavfsiz va qulay muloqot uchun raqamli yordam.','Digital tools for safer and accessible communication.')+'</p></div><button class="chip" data-nav="tools">'+t('Все инструменты','Barcha vositalar','All tools')+'</button></div>'+toolCards()+'</section>'}
function toolsPage(){return '<main class="wrap"><div class="page-head"><h1>'+t('Цифровые инструменты','Raqamli vositalar','Digital toolkit')+'</h1><p>'+t('Выберите инструмент для вашей ситуации.','Vaziyatingizga mos vositani tanlang.','Choose the tool that fits your situation.')+'</p></div><div class="notice safe">'+t('Туристическая полиция — специальное демонстрационное учреждение.','Turistik politsiya — alohida demo muassasa.','Tourist Police is a dedicated demo institution.')+'</div><div class="tool-grid" style="margin-bottom:20px"><button class="card tool-card" data-place="tourist-police"><div class="module-icon blue">TP</div><h3>Tourist Police</h3><p>'+t('Многоязычные обращения туристов.','Turistlarning ko‘p tilli murojaatlari.','Multilingual tourist requests.')+'</p><span class="tool-open">'+t('Открыть','Ochish','Open')+'</span></button></div>'+toolCards()+'</main>'}
function livePage(){return '<main class="wrap"><div class="page-head"><span class="badge blue">LIVE TRANSLATOR</span><h1 style="margin-top:8px">'+t('Разговор без барьеров','To‘siqlarsiz suhbat','Conversation without barriers')+'</h1><p>'+t('Переводите фразы по очереди и озвучивайте результат.','Navbat bilan gapiring, tarjima qiling va natijani tinglang.','Take turns speaking, translating and listening.')+'</p></div><div class="notice">'+t('Машинный перевод может ошибаться. Свободный текст передаётся внешнему сервису; не вводите личные данные. Голос зависит от поддержки браузера.','Mashina tarjimasida xato bo‘lishi mumkin. Erkin matn tashqi xizmatga uzatiladi; shaxsiy ma’lumot kiritmang. Ovoz brauzerga bog‘liq.','Machine translation may make mistakes. Free text is sent to an external service; do not enter personal data. Voice depends on browser support.')+'</div><div class="layout"><section class="card"><h2>'+t('Языковая пара','Til juftligi','Language pair')+'</h2><div class="lang-pair"><div><label class="label">'+t('С языка','Qaysi tildan','From')+'</label>'+langSelect('liveFrom',liveFrom)+'</div><button class="swap" id="liveSwap" title="'+t('Поменять языки','Tillarni almashtirish','Swap languages')+'">⇄</button><div><label class="label">'+t('На язык','Qaysi tilga','To')+'</label>'+langSelect('liveTo',liveTo)+'</div></div><div class="field" style="margin-top:18px"><label for="liveText">'+t('Текст или голос','Matn yoki ovoz','Text or voice')+'</label><textarea id="liveText" maxlength="1000" placeholder="'+t('Введите фразу…','Iborani kiriting…','Enter a phrase…')+'">'+esc(liveInput)+'</textarea><div class="actions"><button id="liveVoice" class="btn outline">🎙 '+t('Говорить','Gapirish','Speak')+'</button><button id="liveTranslate" class="btn" '+(liveBusy?'disabled':'')+'>'+t('Перевести','Tarjima qilish','Translate')+'</button></div><p id="liveStatus" class="tiny" role="status"></p></div></section><section class="card"><div class="sectionhead"><h2 style="margin:0">'+t('Диалог','Suhbat','Conversation')+'</h2><button class="chip" id="liveClear">'+t('Очистить','Tozalash','Clear')+'</button></div><div id="liveLog" class="list">'+liveLogMarkup()+'</div></section></div></main>'}
function liveLogMarkup(){return liveLog.length?liveLog.map((x,i)=>'<div class="ticket"><div class="ticket-meta"><span class="badge blue">'+esc(langs[x.from])+' → '+esc(langs[x.to])+'</span><span class="tiny">'+esc(modeLabel(x.mode))+'</span></div><p class="subtle">'+esc(x.original)+'</p><p class="big-translation">'+esc(x.result||t('Перевод недоступен','Tarjima mavjud emas','Translation unavailable'))+'</p>'+(x.result?'<button class="chip" data-liveplay="'+i+'">🔊 '+t('Озвучить','Ovoz berish','Read aloud')+'</button>':'')+'</div>').join(''):'<div class="empty">'+t('Здесь появятся переведённые фразы.','Tarjima qilingan iboralar shu yerda ko‘rinadi.','Translated turns appear here.')+'</div>'}
async function liveTranslate(){if(liveBusy)return;let text=($('#liveText')?.value||liveInput).trim();if(!text)return show(t('Введите фразу','Ibora kiriting','Enter a phrase'));liveInput=text;liveBusy=true;const b=$('#liveTranslate');if(b){b.disabled=true;b.textContent=t('Переводим…','Tarjima qilinmoqda…','Translating…')}const from=liveFrom,to=liveTo;const r=await translate(text,from,to);liveLog.unshift({original:text,result:r.text,from,to,mode:r.mode});liveBusy=false;liveInput='';if(view==='live'){render();if(r.mode==='unavailable')show(t('Сервис перевода недоступен','Tarjima xizmati mavjud emas','Translation unavailable'))}}
function liveVoiceStart(){
 const R=window.SpeechRecognition||window.webkitSpeechRecognition;const el=$('#liveStatus');if(!R){if(el)el.textContent=t('Браузер не поддерживает распознавание. Введите текст.','Brauzer ovozni tanimaydi. Matn kiriting.','Speech recognition unsupported; type instead.');return}
 if(liveSpeech){try{liveSpeech.stop()}catch{}return}
 try{const r=new R();liveSpeech=r;r.lang={en:'en-US',uz:'uz-UZ',ru:'ru-RU'}[liveFrom];r.interimResults=false;r.onstart=()=>{if($('#liveStatus'))$('#liveStatus').textContent=t('Слушаю…','Tinglayapman…','Listening…');if($('#liveVoice'))$('#liveVoice').textContent='■ '+t('Остановить','To‘xtatish','Stop')};r.onresult=e=>{if(view!=='live')return;liveInput=e.results[0][0].transcript.slice(0,1000);$('#liveText').value=liveInput;liveTranslate()};r.onerror=e=>{if($('#liveStatus'))$('#liveStatus').textContent=t('Микрофон недоступен. Проверьте разрешения или введите текст.','Mikrofon ishlamayapti. Ruxsatni tekshiring yoki matn kiriting.','Microphone unavailable. Check permissions or type text.')};r.onend=()=>{liveSpeech=null;if($('#liveVoice'))$('#liveVoice').textContent='🎙 '+t('Говорить','Gapirish','Speak')};r.start()}catch(e){if(el)el.textContent=t('Не удалось запустить микрофон','Mikrofon ishga tushmadi','Could not start microphone')}
}
function offlinePage(){return '<main class="wrap"><div class="page-head"><span class="badge '+(navigator.onLine?'blue':'')+'">'+(navigator.onLine?t('Онлайн · готовые фразы','Onlayn · tayyor iboralar','Online · ready phrases'):t('Офлайн','Oflayn','Offline'))+'</span><h1 style="margin-top:8px">'+t('Офлайн-разговорник','Oflayn so‘zlashgich','Offline phrasebook')+'</h1><p>'+t('Подготовленные фразы доступны без перевода и без аккаунта, после первой онлайн-загрузки страницы.','Tayyor iboralar sahifa birinchi marta onlayn yuklangandan keyin akkauntsiz va internetsiz ochiladi.','Prepared phrases are available without translation or an account after the first online visit.')+'</p></div><div class="notice safe">'+t('Загрузите страницу перед поездкой. Сохраните важные фразы или сделайте снимок экрана.','Safardan oldin sahifani yuklang. Muhim iboralarni saqlang yoki skrinshot qiling.','Open this page before travelling. Save important phrases or take a screenshot.')+'</div><section class="card"><div class="catalog-controls"><input id="offlineSearch" type="search" value="'+esc(offlineQuery)+'" placeholder="'+t('Поиск фразы или учреждения…','Ibora yoki muassasa qidirish…','Search phrases or institutions…')+'"><div class="lang-pair compact">'+langSelect('offlineFrom',offlineFrom)+'<span>→</span>'+langSelect('offlineTo',offlineTo)+'</div></div><div id="offlineList" class="offline-list">'+offlineMarkup()+'</div></section></main>'}
function offlineMarkup(){let q=offlineQuery.trim().toLowerCase();return Object.entries(I).map(([id,p])=>{const found=p.phrases.filter(x=>!q||[...Object.values(p.title),...Object.values(x)].join(' ').toLowerCase().includes(q));if(!found.length)return '';return '<section class="offline-group"><h3>'+esc(tr(p.title))+'</h3>'+found.map(x=>'<div class="offline-line"><div><strong>'+esc(x[offlineFrom])+'</strong><p>'+esc(x[offlineTo])+'</p></div><button class="chip" data-offlineplay="'+esc(phrasebook.indexOf(x))+'">🔊</button></div>').join('')+'</section>'}).join('')||'<div class="empty">'+t('Ничего не найдено','Hech narsa topilmadi','No results')+'</div>'}
const guideTopics=()=>[
 {id:'tourist-police',keys:['passport','lost','police','stolen','help','pasport','yo‘qot','yoqot','politsiya','o‘g‘ir','паспорт','потер','полици','кража'],label:t('Потерянный документ или помощь','Yo‘qolgan hujjat yoki yordam','Lost document or assistance'),answer:t('Для тестового обращения выберите туристическую полицию. При реальной угрозе звоните в официальную службу.','Demo murojaat uchun Turistik politsiyani tanlang. Haqiqiy xavfda rasmiy xizmatga qo‘ng‘iroq qiling.','Choose Tourist Police for a demo request. For real danger, contact official services.')},
 {id:'airport',keys:['airport','flight','baggage','gate','aeroport','parvoz','bagaj','аэропорт','багаж','рейс'],label:t('Рейс и багаж','Parvoz va bagaj','Flight and baggage'),answer:t('Обратитесь в справочную аэропорта и подготовьте номер рейса, если это необходимо. Не вводите личные данные в демо.','Aeroport ma’lumot xizmatiga murojaat qiling. Demoda shaxsiy ma’lumot kiritmang.','Select the airport information desk. Do not enter personal information in the demo.')},
 {id:'hotel',keys:['hotel','room','booking','reservation','mehmonxona','xona','bron','отель','гостиниц','номер','бронир'],label:t('Гостиница или бронирование','Mehmonxona yoki bron','Hotel or reservation'),answer:t('Выберите гостиницу, чтобы спросить об услугах, заселении или бронировании.','Xizmatlar, joylashish yoki bron haqida so‘rash uchun mehmonxonani tanlang.','Choose the hotel to ask about services, check-in or reservations.')},
 {id:'hospital',keys:['hospital','doctor','medical','appointment','shifoxona','shifokor','qabul','больниц','врач','медицин'],label:t('Медицинская справочная','Tibbiy ma’lumot','Hospital information'),answer:t('Для обычных организационных вопросов выберите больницу. В неотложной ситуации обращайтесь напрямую в экстренные службы.','Tashkiliy savollar uchun shifoxonani tanlang. Shoshilinch holatda tezkor xizmatga bevosita murojaat qiling.','Use the hospital for administrative questions. In an emergency, contact official emergency services directly.')},
 {id:'railway',keys:['train','station','platform','railway','poyezd','vokzal','platforma','поезд','вокзал','платформ'],label:t('Поезд и вокзал','Poyezd va vokzal','Train and station'),answer:t('Откройте раздел вокзала, чтобы спросить о билетах, расписании или платформе.','Chipta, jadval yoki platforma uchun vokzal bo‘limini oching.','Open the railway station for ticket, schedule or platform questions.')},
 {id:'restaurant',keys:['food','restaurant','menu','allergy','cafe','coffee','taom','restoran','menyu','qahva','еда','ресторан','меню','кофе','кафе'],label:t('Кафе и ресторан','Kafe va restoran','Café and restaurant'),answer:t('Выберите ресторан или кафе для вопросов о меню, составе и оплате.','Menyu, taom tarkibi va to‘lov uchun restoran yoki kafeni tanlang.','Choose a restaurant or café for menu, ingredients and payment questions.')},
 {id:'mall',keys:['mall','shopping','shop','return','savdo','do‘kon','xarid','магазин','торгов','возврат'],label:t('Покупки и навигация','Xarid va yo‘l topish','Shopping and directions'),answer:t('Выберите торговый центр для вопросов о магазинах и навигации.','Do‘konlar va yo‘nalish uchun savdo markazini tanlang.','Choose the shopping centre for shops and directions.')},
 {id:'museum',keys:['museum','tour','ticket','muzey','ekskursiya','музей','экскурс'],label:t('Музеи и экскурсии','Muzey va ekskursiya','Museums and tours'),answer:t('Откройте музей, чтобы узнать об экскурсиях и правилах посещения.','Ekskursiya va tashrif qoidalari uchun muzeyni tanlang.','Open the museum for tours and visitor information.')},
 {id:'bank',keys:['bank','cash','currency','money','pul','valyuta','банк','деньг','валют'],label:t('Банковская справочная','Bank ma’lumoti','Bank information'),answer:t('Выберите банк для общих вопросов обслуживания. Не вводите финансовые данные.','Umumiy xizmat savollari uchun bankni tanlang. Moliyaviy ma’lumot kiritmang.','Choose the bank for general service questions. Do not enter financial information.')},
];
function guidePage(){return '<main class="wrap"><div class="page-head"><span class="badge blue">SMART GUIDE</span><h1 style="margin-top:8px">'+t('Помощник туриста','Turist yordamchisi','Tourist assistant')+'</h1><p>'+t('Опишите ситуацию — помощник подберёт раздел и подходящие фразы.','Vaziyatni yozing — yordamchi mos bo‘lim va iboralarni tanlaydi.','Describe a situation and the assistant will suggest a service and useful phrases.')+'</p></div><div class="layout"><section class="card"><h2>'+t('Чем помочь?','Qanday yordam kerak?','How can we help?')+'</h2><form id="guideForm"><div class="field"><textarea id="guideText" maxlength="300" placeholder="'+t('Например: я потерял багаж…','Masalan: bagajimni yo‘qotdim…','For example: I lost my baggage…')+'"></textarea></div><button class="btn full" type="submit">'+t('Подобрать помощь','Yordamni topish','Find assistance')+'</button></form><h3 style="margin-top:23px">'+t('Популярные ситуации','Ommabop vaziyatlar','Popular situations')+'</h3><div class="chips">'+guideTopics().map((g,i)=>'<button class="chip" data-guide="'+i+'">'+esc(g.label)+'</button>').join('')+'</div><p class="tiny" style="margin-top:14px">'+t('Это помощник по ключевым словам и заранее подготовленным сценариям, не официальный консультант.','Bu kalit so‘zlar va tayyor ssenariylar asosidagi yordamchi, rasmiy maslahatchi emas.','This assistant uses keywords and prepared scenarios; it is not an official adviser.')+'</p></section><section class="card"><h2>'+t('Рекомендация','Tavsiya','Recommendation')+'</h2><div id="guideResult">'+guideMarkup()+'</div></section></div></main>'}
function guideMarkup(){if(!guideResult)return '<div class="empty">'+t('Выберите ситуацию или напишите вопрос.','Vaziyatni tanlang yoki savol yozing.','Choose a situation or type a question.')+'</div>';if(guideResult==='none')return '<div class="notice">'+t('Не найдено точное совпадение. Выберите учреждение вручную.','Aniq moslik topilmadi. Muassasani qo‘lda tanlang.','No exact match. Choose an institution manually.')+'</div><button class="btn full" data-nav="institutions">'+t('Каталог','Katalog','Catalog')+'</button>';const p=I[guideResult.id];return '<span class="badge">'+esc(guideResult.label)+'</span><h3 style="margin-top:16px">'+esc(tr(p.title))+'</h3><p>'+esc(guideResult.answer)+'</p><div class="stack">'+p.phrases.slice(0,3).map(x=>'<div class="ticket"><strong>'+esc(tr(x))+'</strong><p>'+esc(x.uz)+'</p></div>').join('')+'</div><button class="btn full" data-place="'+guideResult.id+'" style="margin-top:15px">'+t('Открыть учреждение','Muassasani ochish','Open institution')+'</button>'}
function findGuide(text){const q=norm(text);let ranked=guideTopics().map(g=>({g,n:g.keys.reduce((n,k)=>n+(q.includes(norm(k))?1:0),0)})).sort((a,b)=>b.n-a.n);guideResult=ranked[0]?.n?ranked[0].g:'none';$('#guideResult').innerHTML=guideMarkup()}
const sosOptions=()=>[L('Потерялся / нужна помощь','Adashdim / yordam kerak','Lost / need help'),L('Потерял документ','Hujjatimni yo‘qotdim','Lost a document'),L('Нужен переводчик','Tarjimon kerak','Need an interpreter')];
function sosPage(){return '<main class="wrap"><div class="page-head"><span class="badge warn">'+t('Открытый раздел безопасности','Ochiq xavfsizlik bo‘limi','Public safety section')+'</span><h1 style="margin-top:8px">Smart SOS</h1><p>'+t('Официальные телефоны для реальной помощи в Узбекистане и безопасный тестовый сценарий для хакатона.','O‘zbekistonda haqiqiy yordam uchun rasmiy telefonlar va xakaton uchun xavfsiz demo ssenariy.','Official numbers for real help in Uzbekistan and a safe hackathon demo scenario.')+'</p></div><div class="sos-warning"><strong>'+t('Реальная чрезвычайная ситуация?','Haqiqiy favqulodda vaziyatmi?','Real emergency?')+'</strong><p>'+t('Не ждите ответа приложения. Звоните напрямую в экстренную службу по месту нахождения. TILPASS не связан с диспетчерской.','Ilova javobini kutmang. Bevosita joylashgan hududingizning tezkor xizmatiga qo‘ng‘iroq qiling. TILPASS dispetcherlik xizmatiga ulanmagan.','Do not wait for an app reply. Call emergency services where you are. TILPASS is not connected to dispatch.')+'</p></div><div class="sos-grid">'+[{n:'112',label:t('Единый экстренный номер','Yagona tezkor yordam raqami','Unified emergency number')},{n:'102',label:t('Полиция','Ichki ishlar','Police')},{n:'1173',label:t('Горячая линия туризма','Xavfsiz turizm call-markazi','Safe tourism hotline')}].map(x=>'<a class="card sos-number" href="tel:'+x.n+'"><strong>'+x.n+'</strong><span>'+esc(x.label)+'</span><span class="chip">'+t('Позвонить','Qo‘ng‘iroq qilish','Call')+'</span></a>').join('')+'</div><p class="tiny">'+t('Номера относятся к Узбекистану. Источники:','Raqamlar O‘zbekistonga tegishli. Manbalar:','Numbers are for Uzbekistan. Sources:')+' <a href="https://my.gov.uz/en/contact" target="_blank" rel="noopener">my.gov.uz</a> · <a href="https://www.gov.uk/foreign-travel-advice/uzbekistan/getting-help" target="_blank" rel="noopener">Travel advice</a></p><section class="card" style="margin-top:25px"><h2>'+t('Тестовое SOS-обращение','Test SOS murojaati','Demo SOS request')+'</h2><p class="subtle">'+t('Имитирует приоритетное обращение к оператору Tourist Police в вашей демо-сессии. Не вызывает реальную полицию.','Demo sessiyangizdagi Tourist Police operatoriga ustuvor murojaatni simulyatsiya qiladi. Haqiqiy politsiyani chaqirmaydi.','Simulates a priority request to the Tourist Police operator in your demo session. Does not contact actual police.')+'</p><div class="field"><label>'+t('Тестовая ситуация','Test vaziyati','Demo situation')+'</label><div class="chips">'+sosOptions().map((x,i)=>'<button class="chip '+(i===sosType?'active':'')+'" data-sos="'+i+'">'+esc(tr(x))+'</button>').join('')+'</div></div><div class="field"><label for="sosLocation">'+t('Условное место (не реальные координаты)','Shartli joy (haqiqiy koordinata emas)','Fictional location (not real coordinates)')+'</label><input id="sosLocation" maxlength="100" value="'+esc(sosLocation)+'" placeholder="'+t('Например: демо-вокзал','Masalan: demo vokzal','For example: demo station')+'"></div><button class="btn sos-btn full" id="sosDemo">'+t('Подготовить тестовое SOS','Test SOS tayyorlash','Prepare demo SOS')+'</button></section></main>'}
function analyticsPage(){return '<main class="wrap"><div class="page-head"><span class="badge blue">SMART ANALYTICS</span><h1 style="margin-top:8px">'+t('Статистика сессии','Sessiya statistikasi','Session analytics')+'</h1><p>'+t('Реальные данные вашей авторизованной демонстрационной сессии.','Sizning avtorizatsiyalangan demo sessiyangizdagi haqiqiy ma’lumotlar.','Actual data from your authorized demo session.')+'</p></div><section class="card" style="margin-bottom:20px"><div class="session"><input id="analyticsRoom" value="'+esc(deskCode)+'" placeholder="SESSION CODE" maxlength="16"><button class="btn" id="analyticsLoad">'+t('Показать статистику','Statistikani ko‘rish','View analytics')+'</button><button class="btn outline" data-nav="desk">'+t('Кабинет оператора','Operator kabineti','Staff desk')+'</button></div><p class="tiny">'+t('Нужна ранее созданная вами сессия оператора.','Avval yaratgan operator sessiyangiz kerak.','Use a staff session you previously created.')+'</p></section><div id="analyticsData">'+analyticsMarkup()+'</div></main>'}
function analyticsMarkup(){if(!analyticsResult)return '<div class="card empty">'+t('Откройте сессию для просмотра данных.','Ma’lumotlarni ko‘rish uchun sessiyani oching.','Open a session to view data.')+'</div>';const a=analyticsResult,metric=(v,label)=>'<div class="card metric"><div><strong>'+esc(v)+'</strong><span>'+label+'</span></div></div>',bar=(rows,label,format)=>'<section class="card"><h2>'+label+'</h2>'+ (rows.length?rows.map(x=>'<div class="bar-item"><div><span>'+esc(format(x.key))+'</span><b>'+x.count+'</b></div><div class="bar-track"><span style="width:'+Math.round(x.count/Math.max(1,a.total)*100)+'%"></span></div></div>').join(''):'<p class="subtle">'+t('Нет обращений','Murojaat yo‘q','No requests')+'</p>')+'</section>';return '<div class="analytics-metrics">'+metric(a.total,t('Всего','Jami','Total'))+metric(a.pending,t('Ожидают','Kutilmoqda','Pending'))+metric(a.answered,t('Обработано','Ko‘rib chiqildi','Handled'))+metric(a.priority,t('Срочные тесты','Ustuvor testlar','Priority tests'))+metric(a.averageMinutes===null?'—':a.averageMinutes+' min',t('Среднее время ответа','O‘rtacha javob vaqti','Average response time'))+'</div><div class="analytics-grid">'+bar(a.byInstitution,t('По учреждениям','Muassasalar bo‘yicha','By institution'),k=>tr(I[k]?.title)||k)+bar(a.byLanguage,t('По языкам','Tillar bo‘yicha','By language'),k=>langs[k]||k)+bar(a.byStatus,t('По статусу','Holat bo‘yicha','By status'),statLabel)+'</div>'}
async function loadAnalytics(){let code=$('#analyticsRoom')?.value.trim().toUpperCase()||deskCode;if(!validRoom(code))return show(t('Введите код сессии','Sessiya kodini kiriting','Enter a session code'));try{analyticsResult=await api('/api/analytics?room='+encodeURIComponent(code));if($('#analyticsData'))$('#analyticsData').innerHTML=analyticsMarkup()}catch(e){analyticsResult=null;if($('#analyticsData'))$('#analyticsData').innerHTML='<div class="notice">'+t('Сессия не найдена или принадлежит другому аккаунту.','Sessiya topilmadi yoki boshqa akkauntga tegishli.','Session not found or belongs to another account.')+'</div>'}}
async function bootAccount(){
 try{const state=await api('/api/me');account={...state,loading:false,offline:false};if(state.profile){chatLanguage=state.profile.language||lang;lang=state.profile.language||lang;localStorage.setItem('tilpass_lang',lang);draft.source=lang;visitorCode=validRoom(room)?room:(state.lastCitizenRoom||makeRoom());deskCode=state.lastDesk||'';if(url.searchParams.get('sos')==='1'&&view==='place'){draft.priority='urgent';draft.original='[DEMO SOS] '+sosOptions()[0][lang]};historyItems=[];citizenItems=[];if(url.searchParams.get('ticket'))citizenId=url.searchParams.get('ticket');}else{historyItems=[];citizenItems=[];deskCode=''}}
 catch(e){account={loading:false,authenticated:false,profile:null,offline:!navigator.onLine,error:true};historyItems=[];citizenItems=[]}
 render();
 
}
function choosePage(){
 if(view==='desk')return home();
 if(account.offline&&!publicViews.has(view))return offlinePage();
 if(publicViews.has(view))return ({qr:qrPage,sos:sosPage,offline:offlinePage,heritage:heritagePage,laws:lawsPage,traditions:traditionsPage}[view])();
 if(!account.authenticated)return authPage();
 if(!account.profile||!account.profile.country)return profilePage(true);
 return ({home,qr:qrPage,place:placePage,inbox:citizenPage,desk:deskPage,tools:toolsPage,profile:profilePage,live:livePage,offline:offlinePage,guide:guidePage,sos:sosPage,analytics:analyticsPage,practice:practicePage}[view]||home)();
}

function home(){
 const base=homeLegacy();
 const a=base.indexOf('<section id="institutions"'),b=base.indexOf('<section class="section">',a+1);
 let clean=base.slice(0,a)+base.slice(b);
 clean=clean.replace(/<div class="metric"><span class="tile-icon">▦<\/span>[\s\S]*?<\/div><\/div>/,'');
 clean=clean.replace(/data-nav="institutions"[^>]*>[^<]*<\/button>/,'data-nav="qr">'+t('Начать общение','Muloqotni boshlash','Start communication')+'</button>').replace(t('Открыть QR-коды','QR-kodlarni ochish','Explore QR codes'),t('Пригласить собеседника','Suhbatdoshni taklif qilish','Invite a participant')).replace(t('Откройте страницу нужного учреждения прямо в браузере.','Kerakli muassasa sahifasini brauzerda oching.','Open the institution’s page directly in your browser.'),t('Присоединитесь к комнате по QR.','QR orqali muloqot xonasiga qo‘shiling.','Join the room by QR.'));
 return clean.replace('</main>',featuresHome()+'<section class="section vp-home"><div><h2>'+t('Виртуальная практика','Virtual amaliyot','Virtual practice')+'</h2><p>'+t('Голосовые профессиональные диалоги и правовые казусы','Ovozli kasbiy muloqot va huquqiy kazuslar','Voice-based professional dialogue and legal cases')+'</p></div><button class="btn mint" data-nav="practice">'+t('Начать практику','Amaliyotni boshlash','Start practice')+'</button></section></main>')
}
function qrPage(){return chatPage()}
document.addEventListener('submit',async e=>{
 if(e.target.id==='profileForm'){e.preventDefault();const name=$('#profileName').value.trim(),language=$('#profileLang').value;const btn=e.target.querySelector('button');btn.disabled=true;try{const result=await api('/api/me',{method:'POST',body:JSON.stringify({name,language,country:$('#profileCountry').value})});account.authenticated=true;account.profile=result.profile;lang=language;localStorage.setItem('tilpass_lang',lang);draft.source=lang;show(t('Профиль сохранён','Profil saqlandi','Profile saved'));if(url.searchParams.get('sos')==='1'&&view==='place'){draft.priority='urgent';draft.original=sosOptions()[0][lang]}render()}catch(e){btn.disabled=false;show(t('Не удалось сохранить профиль','Profil saqlanmadi','Could not save your profile'))}}
 if(e.target.id==='guideForm'){e.preventDefault();findGuide($('#guideText').value)}
});
document.addEventListener('click',async e=>{
 const b=e.target.closest('button');if(!b)return;
 if(b.dataset.liveplay!==undefined){const x=liveLog[Number(b.dataset.liveplay)];if(x)speech(x.result,x.to)}
 if(b.dataset.offlineplay!==undefined){const x=phrasebook[Number(b.dataset.offlineplay)];if(x)speech(x[offlineTo],offlineTo)}
 if(b.dataset.guide!==undefined){guideResult=guideTopics()[Number(b.dataset.guide)];$('#guideResult').innerHTML=guideMarkup()}
 if(b.dataset.sos!==undefined){sosType=Number(b.dataset.sos);document.querySelectorAll('[data-sos]').forEach(x=>x.classList.toggle('active',Number(x.dataset.sos)===sosType))}
 if(b.id==='liveTranslate')await liveTranslate();
 if(b.id==='liveSwap'){liveInput=$('#liveText').value;[liveFrom,liveTo]=[liveTo,liveFrom];render()}
 if(b.id==='liveVoice')liveVoiceStart();
 if(b.id==='liveClear'){liveLog=[];$('#liveLog').innerHTML=liveLogMarkup()}
 if(b.id==='sosDemo'){
  if(!isRegistered()){location.href='/?place=tourist-police&sos=1';return}
  const msg=sosOptions()[sosType][lang],locationText=sosLocation.trim();navigate('place','tourist-police');draft.priority='urgent';draft.source=lang;draft.original='[DEMO SOS] '+msg+(locationText?' · '+locationText:'');render();
 }
 if(b.id==='analyticsLoad')await loadAnalytics();
});
document.addEventListener('change',e=>{
 if(e.target.id==='liveFrom')liveFrom=e.target.value;
 if(e.target.id==='liveTo')liveTo=e.target.value;
 if(e.target.id==='offlineFrom'){offlineFrom=e.target.value;$('#offlineList').innerHTML=offlineMarkup()}
 if(e.target.id==='offlineTo'){offlineTo=e.target.value;$('#offlineList').innerHTML=offlineMarkup()}
});
document.addEventListener('input',e=>{
 if(e.target.id==='liveText')liveInput=e.target.value;
 if(e.target.id==='offlineSearch'){offlineQuery=e.target.value;$('#offlineList').innerHTML=offlineMarkup()}
 if(e.target.id==='sosLocation')sosLocation=e.target.value;
});
window.addEventListener('online',()=>{if(account.offline)bootAccount()});
// Bootstrap after public visitor modules have loaded.


const heritagePhotos={
  "0": {
    "url": "https://www.advantour.com/img/uzbekistan/images/index.jpg",
    "source": "https://www.advantour.com/uzbekistan/",
    "domain": "advantour.com",
    "alternatives": [
      {
        "url": "https://admin.turizmus.com/userfiles/myResource/articles/20241210/uzbeg-szamarkand-registan.jpg",
        "source": "https://turizmus.com/cikk/utazas/uzbegisztan-latnivalok-selyemut-khiva-szamarkand-buhara",
        "domain": "turizmus.com"
      },
      {
        "url": "https://thetravelhackinglife.com/wp-content/uploads/2022/09/Registan-Samarkand-Uzbekistan.jpg",
        "source": "https://thetravelhackinglife.com/best-places-to-visit-in-uzbekistan/",
        "domain": "thetravelhackinglife.com"
      }
    ]
  },
  "1": {
    "url": "https://res.cloudinary.com/dk0ndttcl/image/upload/q_auto%3Aeco/v1/stw/rhfvnkji1r1h1fffom9f",
    "source": "https://stworld.jp/area/uzbekistan/spot/xiva/itchan_kara",
    "domain": "stworld.jp",
    "alternatives": [
      {
        "url": "https://storage.kun.uz/source/1/vFYChp2fsTQCUDDJTz_KPgPtkb0Bpu06.jpg",
        "source": "https://kun.uz/news/2016/07/08/ican-kala-dunedagi-zierat-kilinisi-zarur-bulgan-eng-azojib-kalalar-untaligidan-zoj-oldi",
        "domain": "kun.uz"
      },
      {
        "url": "https://ichef.bbci.co.uk/news/raw/cpsprodpb/c089/live/ddee4be0-5e49-11ef-b43e-6916dcba5cbf.jpg",
        "source": "https://elaph.com/Web/Economics/2024/08/1546458.html",
        "domain": "elaph.com"
      },
      {
        "url": "https://www.mustseespots.com/uzbekistan/img/itchan-kala.jpg",
        "source": "https://www.mustseespots.com/uzbekistan/itchan-kala",
        "domain": "mustseespots.com"
      }
    ]
  },
  "2": {
    "url": "https://img.pac.ru/resorts/213093/425751/big/EAA834CCC0A880142FFE6B4332B558D9.jpg",
    "source": "https://www.pac.ru/guide/uzbekistan/bukhara/",
    "domain": "pac.ru",
    "alternatives": [
      {
        "url": "https://cdn.tripster.ru/thumbs2/d462356a-95de-11ef-ad37-9e1cb8aba908.1200x1000.jpeg",
        "source": "https://account.travel/excursions/54127-uvidet-buharu-i-vlubitsa.html",
        "domain": "account.travel"
      },
      {
        "url": "https://www.tour-edition.de/media/images/country/83/xl_Usbekistan_Buchara_Kalan%20Moschee_as_tour_298865133_ie.jpeg",
        "source": "https://www.rundreisen.de/de/usbekistan/buchara-kalyan-moschee.html",
        "domain": "rundreisen.de"
      },
      {
        "url": "https://asset.watch.impress.co.jp/img/trw/docs/2038/419/011_l.jpg",
        "source": "https://travel.watch.impress.co.jp/docs/news/tabirepo/2038419.html",
        "domain": "travel.watch.impress.co.jp"
      },
      {
        "url": "https://www.mirarab.uz/papka/bulim/01-07-17-01-43.jpg",
        "source": "https://www.mirarab.uz/ruknlar/1228",
        "domain": "mirarab.uz"
      }
    ]
  },
  "3": {
    "url": "https://www.travel4pictures.com/img/s/v-10/p3684817670-4.jpg",
    "source": "https://www.travel4pictures.com/gate_of_ak_saray_palace_shahrisabz_09-2019",
    "domain": "travel4pictures.com",
    "alternatives": [
      {
        "url": "https://lp-cms-production.imgix.net/2023-05/shutterstock2011097111.jpg?auto=format%2Ccompress&crop=faces%2Cedges&fit=crop&q=72&w=1920",
        "source": "https://www.lonelyplanet.com/points-of-interest/ak-saray-palace/1384375",
        "domain": "lonelyplanet.com"
      },
      {
        "url": "https://dwc.kg/wp-content/uploads/2023/08/lanwfq6tct9aisohoonq-748x759.jpg",
        "source": "https://dwc.kg/en/places/aksaray-palace-in-shakhrisabz/",
        "domain": "dwc.kg"
      }
    ]
  },
  "4": {
    "url": "https://www.pelago.com/img/products/UZ-Uzbekistan/ayaz-kala--toprak-kala-private-fortress-daytrip-from-khiva/e833f39f-253c-474e-aa41-846c92e2a370_ayaz-kala--toprak-kala-private-fortress-daytrip-from-khiva-large.jpg",
    "source": "https://www.pelago.com/en/activity/pjh5qlgt6-ayaz-kala--toprak-kala-private-fortress-daytrip-from-khiva-khiva/",
    "domain": "pelago.com",
    "alternatives": []
  },
  "5": {
    "url": "https://transindus.co.uk/storage/fergana-valley-kokand-the-khudayar-khan-palace-uzbekistan.jpg",
    "source": "https://transindus.co.uk/blog/the-5-stans-of-central-asia",
    "domain": "transindus.co.uk",
    "alternatives": [
      {
        "url": "https://mindtrip.ai/attractions/6298/ecfb/ce0b/e674/d60e/8fff/1240/923f",
        "source": "https://mindtrip.ai/attraction/kokand-fergana/palace-khudayar-khan/at-258O1fYb",
        "domain": "mindtrip.ai"
      }
    ]
  },
  "6": {
    "url": "https://images.locationscout.net/2024/06/hazrati-imam-complex-uzbekistan-vsyi.webp?h=1400&q=80",
    "source": "https://www.locationscout.net/uzbekistan/28068-hazrati-imam-complex",
    "domain": "locationscout.net",
    "alternatives": [
      {
        "url": "https://wallpapercat.com/w/full/b/3/4/643468-2000x1250-desktop-hd-uzbekistan-wallpaper-photo.jpg",
        "source": "https://wallpapercat.com/uzbekistan-wallpapers",
        "domain": "wallpapercat.com"
      },
      {
        "url": "https://avesta.tj/wp-content/uploads/2023/07/4cd8bd53.jpg",
        "source": "https://avesta.tj/2023/07/20/uzbekistan-kompleks-hazrati-imam/",
        "domain": "avesta.tj"
      }
    ]
  },
  "7": {
    "url": "https://uzbekistan.travel/storage/app/media/nargiza/cropped-images/cropped-images/DJI_0027-0-0-0-0-1583387658-0-0-0-0-1583387697.jpg",
    "source": "https://uzbekistan.travel/en/o/sultan-saodat/",
    "domain": "uzbekistan.travel",
    "alternatives": [
      {
        "url": "https://www.orexca.com/img/uzbekistan/termez/sultan_saodat.jpg",
        "source": "https://www.orexca.com/uzbekistan/termez/sultan_saodat.htm",
        "domain": "orexca.com"
      },
      {
        "url": "https://images.unsplash.com/photo-1742973266627-2a41a18d9f80?fm=jpg&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D&ixlib=rb-4.1.0&q=60&w=3000",
        "source": "https://unsplash.com/photos/ancient-architecture-with-blue-arched-entrance-S2RyISZA3SM",
        "domain": "unsplash.com"
      }
    ]
  },
  "8": {
    "url": "https://uzbekistan.travel/storage/app/media/Rasmlar/Navoiy/cropped-images/2T0A0144-0-0-0-0-1738326340.jpg",
    "source": "https://uzbekistan.travel/uz/o/raboti-malik-karvonsaroyi/",
    "domain": "uzbekistan.travel",
    "alternatives": [
      {
        "url": "https://media.licdn.com/dms/image/v2/C5612AQFt3XeWh15XKw/article-cover_image-shrink_720_1280/article-cover_image-shrink_720_1280/0/1520095044080?e=2147483647&t=tHZnMjtxJKO0pWKSc60cixmL5iRdRHj1VzN-uH683wM&v=beta",
        "source": "https://www.linkedin.com/pulse/beautiful-rabati-malik-caravanserai-uzbekistan-greg-stephenson",
        "domain": "linkedin.com"
      },
      {
        "url": "https://about-planet.ru/images/asia/arxitektura/karavan_saray/karavan-saray-rabat-malik.jpg",
        "source": "https://about-planet.ru/arhitektura-azii/karavan-saraj-rabat-malik",
        "domain": "about-planet.ru"
      }
    ]
  },
  "9": {
    "url": "https://visitsilkroad.org/wp-content/uploads/2021/05/Mingtepa-Archaeological-site-Andijan-2.jpg",
    "source": "https://visitsilkroad.org/destination/uzbekistan/andijan/",
    "domain": "visitsilkroad.org",
    "alternatives": [
      {
        "url": "https://visitsilkroad.org/wp-content/uploads/2021/07/Remains-of-the-settlement-of-Ershi-Mingtepa-featured_image-1024x576.jpg",
        "source": "https://visitsilkroad.org/location/uzbekistan/",
        "domain": "visitsilkroad.org"
      },
      {
        "url": "https://cdn1.img.sputniknews.uz/img/16/71/167130_0%3A397%3A2009%3A1527_1920x0_80_0_0_586c1afcd464bf7b273c5b30db3e6f34.jpg",
        "source": "https://oz.sputniknews.uz/20170111/4569256.html",
        "domain": "oz.sputniknews.uz"
      }
    ]
  },
  "10": {
    "url": "https://uzbekistan.travel/storage/app/media/uploaded-files/axsikent2.jpg",
    "source": "https://uzbekistan.travel/en/o/ancient-city-of-akhsikent/",
    "domain": "uzbekistan.travel",
    "alternatives": [
      {
        "url": "https://cdn.uza.uz/2025/04/17/17/31/0c09WXJCwzE7xhL6rKGVBNqRgjdbY03B_front.jpg",
        "source": "https://uza.uz/oz/posts/axsikent-tarix-va-kelajak-maskani_710544",
        "domain": "uza.uz"
      },
      {
        "url": "https://www.uzdaily.uz/media/filer_public/c3/04/c3045dfb-e8ce-458d-8eb8-064497ab61d7/ahsikent.jpg",
        "source": "https://www.uzdaily.uz/en/rare-artifacts-discovered-in-namangan-region/",
        "domain": "uzdaily.uz"
      }
    ]
  },
  "11": {
    "url": "https://www.meros.uz/upload/2017/02/a33fb9802cc40d9979fdfee5be8cd843-large.jpg",
    "source": "https://meros.uz/en/object/sad-ibn-abu-vaqqos-ziyoratgohi",
    "domain": "meros.uz",
    "alternatives": [
      {
        "url": "https://www.uztrips.com/uploads/sights/0278f918b9c69798e2715f1df7dd6a05.jpg",
        "source": "https://www.uztrips.com/en/sights/-sayd-ibn-abu-vakkos",
        "domain": "uztrips.com"
      },
      {
        "url": "https://photocdn.photogoroda.com/source2/cn9787/r9806/c9807/93738271.jpg?v=20171213112136",
        "source": "https://photogoroda.com/foto-446997-sad-ibn-vaqqos.html",
        "domain": "photogoroda.com"
      }
    ]
  },
  "13": {
    "url": "https://www.turkestantravel.com/wp-content/uploads/2021/03/Zangiota.jpg",
    "source": "https://www.turkestantravel.com/en/sights/zangiota-complex-in-tashkent/",
    "domain": "turkestantravel.com",
    "alternatives": [
      {
        "url": "https://eurasia.travel/wp-content/uploads/2025/02/5.-A-modern-view-of-the-minaret-of-the-mausoleum.jpg",
        "source": "https://eurasia.travel/uzbekistan/tashkent/zangi-ata-mausoleum/",
        "domain": "eurasia.travel"
      }
    ]
  },
  "14": {
    "url": "https://cdn.uza.uz/2025/09/22/12/32/BZTozMvn3JXaTummQc6UsrfVSmFXHHBN_normal.jpg",
    "source": "https://uza.uz/uz/posts/yogochli-sardoba-yunesko-ekspertlari-etiborida_762839",
    "domain": "uza.uz",
    "alternatives": [
      {
        "url": "https://cdn.uza.uz/2026/09/16/17/25/PtpyCQmwyjz2FZcJ1j7ClXEgRBb4RCPz_normal.png",
        "source": "https://uza.uz/ar/posts/yogochli-sardoba-tarix-va-turizm-uygunlashgan-maskan_909804",
        "domain": "uza.uz"
      }
    ]
  },
  "15": {
    "url": "https://st.muslim.uz/cache/3/c/b/d/c/3cbdc18541451f9c9c99d7d7ef3204df13992017.jpeg",
    "source": "https://www.muslim.uz/uz/e/post/38907-qadimiy-xovos-tarixi",
    "domain": "muslim.uz",
    "alternatives": []
  },
  "16": {
    "url": "https://storage.ghost.io/c/3d/7a/3d7a9d4f-523d-4b3a-bd88-983527ffbe27/content/images/size/w2000/2025/12/shah-i-zinda-necropolis-in-samarkand-uzbekistan-2024-10-16-12-18-25-utc.jpg",
    "source": "https://blog.zomunk.com/uzbekistan-travel-guide-for-indians/",
    "domain": "blog.zomunk.com",
    "alternatives": []
  },
  "17": {
    "url": "https://imcdn.bolshayastrana.com/1200x00/f3eb0d31735b14530975db22f89555d57c78d693d814e704bb63fffb2580aaba.jpeg",
    "source": "https://klubgidov.ru/dostoprimechatelnosti/mavzolej-gur-ehmir-770",
    "domain": "klubgidov.ru",
    "alternatives": []
  },
  "21": {
    "url": "https://cdn.elebase.io/173fe953-8a63-4a8a-8ca3-1bacb56d78a5/65af0ec9-951a-4824-8b73-8f5122a45d75-shutterstock_2031169988.jpg?q=90",
    "source": "https://visitworldheritage.com/en/eu/lyabi-hauz-plaza/931c8af6-17b4-4b78-bbcc-85b4b3ea2962",
    "domain": "visitworldheritage.com",
    "alternatives": [
      {
        "url": "https://dynamic-media-cdn.tripadvisor.com/media/photo-o/16/b4/48/63/photo0jpg.jpg?h=-1&s=1&w=1000",
        "source": "https://www.tripadvisor.co.uk/Attractions-g303936-Activities-Bukhara_Bukhara_Province.html",
        "domain": "tripadvisor.co.uk"
      }
    ]
  },
  "22": {
    "url": "https://www.sundaytour.com.tw/upfiles/chinese/attractions/tw_attractions_caty01668498035.jpg",
    "source": "https://www.sundaytour.com.tw/zh-tw/attractions/detail.php?pid=858",
    "domain": "sundaytour.com.tw",
    "alternatives": []
  },
  "23": {
    "url": "https://cdn.elebase.io/173fe953-8a63-4a8a-8ca3-1bacb56d78a5/35c8164f-8861-4f1f-b876-138e52d7930c-shutterstock_2090279758.jpg?q=75",
    "source": "https://visitworldheritage.com/en/eu/juma-mosque/fb97900e-46b6-40e1-bb44-6209a665980b",
    "domain": "visitworldheritage.com",
    "alternatives": []
  },
  "24": {
    "url": "https://extraguide.ru/images/blog/2023/07-01-ilm8u4-dvorets-tash-hauli.jpg",
    "source": "https://extraguide.ru/uzbekistan/khiva/sights/",
    "domain": "extraguide.ru",
    "alternatives": [
      {
        "url": "https://res.cloudinary.com/enchanting/q_70%2Cf_auto%2Cw_1000%2Ch_800%2Cc_fit/hj-web/2024/11/Uzbekistan-historical-city-of-Khiva-the-courtyard-of-the-Tach-Khaouli-Palace-shutterstock_2096115427-1.jpg",
        "source": "https://www.hayesandjarvis.co.uk/holidays/uzbekistan",
        "domain": "hayesandjarvis.co.uk"
      },
      {
        "url": "https://tury.ru/turyclub.img.php?.jpg=&img=636b3d584d4c070943b3db30c210f29d&src=12ac3b53d69d8c8f0e0452f9acd9aea1%2FAdVzFHb-%2F9MT2O5I8.jpg",
        "source": "https://tury.ru/sight/id/16249-dvorec-tash-hauli-16249",
        "domain": "tury.ru"
      },
      {
        "url": "https://lp-cms-production.imgix.net/2023-05/shutterstockeditorial2074056119.jpg?auto=format%2Ccompress&crop=faces%2Cedges&fit=crop&h=821&q=72&w=1095",
        "source": "https://www.lonelyplanet.com/points-of-interest/tosh-hovli-palace/443765",
        "domain": "lonelyplanet.com"
      }
    ]
  },
  "27": {
    "url": "https://www.advantour.com/img/uzbekistan/andijan/jami-complex.jpg",
    "source": "https://www.advantour.com/uzbekistan/andijan/djami.htm",
    "domain": "advantour.com",
    "alternatives": [
      {
        "url": "https://people-travels.com/storage/images/mGTnFTQarjHQnplGCg2ltMcu2KxUX5mgtUJV4YK5.jpg",
        "source": "https://people-travels.com/cities/andijan-history",
        "domain": "people-travels.com"
      }
    ]
  },
  "28": {
    "url": "https://mdktravel.com/uploads/images/places/org/IHhnpgrAz99V.jpg",
    "source": "https://mdktravel.com/places/mausoleum-of-khoja-amin",
    "domain": "mdktravel.com",
    "alternatives": [
      {
        "url": "https://mdktravel.com/uploads/images/places/org/GFEVHExQkqdt.jpg",
        "source": "https://mdktravel.com/places/mausoleum-of-khoja-amin",
        "domain": "mdktravel.com"
      }
    ]
  },
  "29": {
    "url": "https://www.sayohatqil.uz/_next/image?q=75&url=%2FDestinations%2FNamangan.jpg&w=3840",
    "source": "https://www.sayohatqil.uz/namangan",
    "domain": "sayohatqil.uz",
    "alternatives": [
      {
        "url": "https://avacasa-images.s3.ap-south-1.amazonaws.com/location-sections/country/uzbekistan/schools/1.jpg",
        "source": "https://avacasa.life/guides/namangan",
        "domain": "avacasa.life"
      }
    ]
  },
  "31": {
    "url": "https://upload.wikimedia.org/wikipedia/commons/7/7f/Petroglyphs_of_animals.jpg",
    "source": "https://en.wikipedia.org/wiki/Sarmishsay",
    "domain": "en.wikipedia.org",
    "alternatives": [
      {
        "url": "https://centralasia-adventures.com/image/new/2cd98c10ed-5-g.jpg",
        "source": "https://centralasia-adventures.com/en/excursion_tour/cultural_tours_in_uzbekistan/excursion-to-sarmish-petroglif-park",
        "domain": "centralasia-adventures.com"
      }
    ]
  },
  "32": {
    "url": "https://www.advantour.com/img/uzbekistan/nurata/chashma-complex.jpg",
    "source": "https://www.advantour.com/uzbekistan/nurata/chashma-complex.htm",
    "domain": "advantour.com",
    "alternatives": [
      {
        "url": "https://www.orexca.com/img/uzbekistan/nurata/nurata.jpg",
        "source": "https://www.orexca.com/uzbekistan/nurata.htm",
        "domain": "orexca.com"
      }
    ]
  },
  "35": {
    "url": "https://abc-tourism.uz/storage/Termez/Fayaztepa%20site%20dome.jpg",
    "source": "https://abc-tourism.uz/services/classic-extended-with-termez-1",
    "domain": "abc-tourism.uz",
    "alternatives": []
  },
  "36": {
    "url": "https://www.mustseespots.com/img/uzbekistan/kirk-kiz-fortress.jpg",
    "source": "https://www.mustseespots.com/uzbekistan/kirk-kiz-fortress/",
    "domain": "mustseespots.com",
    "alternatives": [
      {
        "url": "https://aboutthepoint.com/media/cache/t1024x1024/original-images/2025/46/crop-Uh6vlcc6SzETCW46h6H8xfe1K.jpeg",
        "source": "https://aboutthepoint.com/en/story/uz-zrv-what-to-see-in-termez-kirk-kyz-fortress-the-legend-of-forty-girls",
        "domain": "aboutthepoint.com"
      }
    ]
  },
  "38": {
    "url": "https://uzbekistan.travel/storage/app/media/uploaded-files/0c481257bcd46b7b1dde75ac8995d8fc.jpg",
    "source": "https://uzbekistan.travel/en/o/sheikhantaur-ensemble/",
    "domain": "uzbekistan.travel",
    "alternatives": [
      {
        "url": "https://central-asia.guide/wp-content/uploads/2023/05/Sheikhantaur-Tashkent.jpg",
        "source": "https://central-asia.guide/uzbekistan/destinations-uz/tashkent/sheikhantaur-memorial-complex/",
        "domain": "central-asia.guide"
      }
    ]
  },
  "39": {
    "url": "https://storage.buzb.uz/image/2025/6/4/f5990e1f-fcfc-4a15-8c5e-5280978a0af5upload-n3-pic4_zoom-1500x1500-22675.jpg",
    "source": "https://buzb.uz/en/news/archaeologists-found-artifacts-from-the-timurid-era-near-tashkent",
    "domain": "buzb.uz",
    "alternatives": [
      {
        "url": "https://www.arkeolojisanat.com/upload/data/images/blog/3_93.jpeg",
        "source": "https://www.arkeolojisanat.com/shop/blog/ozbekistandaki-sahruhiye-kazilarinda-saray-kalintilari-bulundu_3_1434217.html",
        "domain": "arkeolojisanat.com"
      }
    ]
  },
  "40": {
    "url": "https://www.advantour.com/img/uzbekistan/tours/3-day-fergana-valley-tour/jami-mosque.jpg",
    "source": "https://www.advantour.com/uzbekistan/tours/3-day-fergana-valley-tour.htm",
    "domain": "advantour.com",
    "alternatives": [
      {
        "url": "https://www.voyageouzbekistan.com/cdn/uz-public/juma_mosquee_kokand.jpg",
        "source": "https://www.voyageouzbekistan.com/guide-ouzbekistan/destination/kokand",
        "domain": "voyageouzbekistan.com"
      }
    ]
  },
  "41": {
    "url": "https://www.ferganatourism.uz/d/damai_shakhon_3.jpg",
    "source": "https://www.ferganatourism.uz/kokand-2/album/kokand-khazira-dakhmanshakhon",
    "domain": "ferganatourism.uz",
    "alternatives": []
  },
  "42": {
    "url": "https://img.sharemyimage.com/Mezquita-de-Bibi-Khanum-Samarcanda---Uzbekistan.jpg",
    "source": "https://viajazo.com/samarkanda",
    "domain": "viajazo.com",
    "alternatives": [
      {
        "url": "https://www.travellers-insight.com/_next/image?q=70&url=%2Fapp%2Fuploads%2F2024%2F11%2Fbibi-khanym1-1536x1152.jpg&w=2560",
        "source": "https://www.travellers-insight.com/asien/usbekistan/samarkand-sehenswuerdigkeiten",
        "domain": "travellers-insight.com"
      },
      {
        "url": "https://cdn.audleytravel.com/1400/1000/60/15996514-bibikhanym-mosque-at-samarkand.jpg",
        "source": "https://www.audleytravel.com/uzbekistan/places-to-go/samarkand",
        "domain": "audleytravel.com"
      },
      {
        "url": "https://wikijoo.ir/images/d/db/%D9%85%D8%B3%D8%AC%D8%AF_%D8%A8%DB%8C_%D8%A8%DB%8C_%D8%AE%D8%A7%D9%86%D9%85.jpg",
        "source": "https://wikijoo.ir/index.php/%D9%85%D8%B3%D8%AC%D8%AF_%D8%A8%DB%8C_%D8%A8%DB%8C_%D8%AE%D8%A7%D9%86%D9%85",
        "domain": "wikijoo.ir"
      }
    ]
  },
  "43": {
    "url": "https://arostr.com/storage/tours/September2023/%D0%B0%D1%80%D0%BA.png",
    "source": "https://arostr.com/en/tours/13-8-days-tashkent-samarkand-shakhrisabz-bukhara-chimgan-parkent",
    "domain": "arostr.com",
    "alternatives": [
      {
        "url": "https://storage.kun.uz/source/11/D021fOmM7pqoN5CXWcF6AW425fAu29Xh.jpg",
        "source": "https://m.kun.uz/en/news/2024/06/28/trip-to-uzbekistan-where-to-go-the-best-time-to-visit-recommendations-for-tourists",
        "domain": "m.kun.uz"
      },
      {
        "url": "https://www.advantour.com/img/tours/silk-road-essentials/ark-fortress.jpg",
        "source": "https://www.advantour.com/silkroad/tours/silk-road-essentials.htm",
        "domain": "advantour.com"
      },
      {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/6/69/Ark_of_Bukhara_2023.9.jpg/2560px-Ark_of_Bukhara_2023.9.jpg",
        "source": "https://commons.wikimedia.org/wiki/File%3AArk_of_Bukhara_2023.9.jpg",
        "domain": "commons.wikimedia.org"
      }
    ]
  },
  "44": {
    "url": "https://images.squarespace-cdn.com/content/v1/66f5e8082e07fa1c5587e912/87d8f5f9-7388-4a36-bcd6-eb698a3cb954/Bukhara%2BSamanid%2BMausoleum.jpg",
    "source": "https://www.provenancemausoleums.com/provenance-mausoleums",
    "domain": "provenancemausoleums.com",
    "alternatives": [
      {
        "url": "https://www.orangesmile.com/extreme/img/main/ismoil-somoniy-maqbarasi_2.jpg",
        "source": "https://www.orangesmile.com/extreme/en/islam-artefacts/ismoil-somoniy-maqbarasi.htm",
        "domain": "orangesmile.com"
      },
      {
        "url": "https://cdn1.img.sputniknews.uz/img/07ea/01/16/55182168_222%3A0%3A959%3A737_1920x0_80_0_0_b164d322361368433cd47012fe21294d.jpg",
        "source": "https://oz.sputniknews.uz/20250411/somoniylar-buxoron-48792429.html",
        "domain": "oz.sputniknews.uz"
      },
      {
        "url": "https://www.meisterdrucke.com/kunstwerke/1260px/Islamic_School_-_Ismail_Samani_Mausoleum_Bukhara_Uzbekistan_914-943_%28photo%29_-_%28MeisterDrucke-1016299%29.jpg",
        "source": "https://www.meisterdrucke.com/kunstdrucke/Islamic-School/1016299/Ismail-Samani-Mausoleum%2C-Buchara%2C-Usbekistan%2C-914-943-%28Foto%29.html",
        "domain": "meisterdrucke.com"
      },
      {
        "url": "https://www.voyageouzbekistan.com/cdn/uz-public/samanids_mausoleum.jpg",
        "source": "https://www.voyageouzbekistan.com/guide-ouzbekistan/attraction/ismail-samani",
        "domain": "voyageouzbekistan.com"
      }
    ]
  },
  "45": {
    "url": "https://www.orientalarchitecture.com/gallery/uzbekistan/karakalpakstan/toprak-kala/misc/toprak-kala_BIG.jpg",
    "source": "https://www.orientalarchitecture.com/sid/1279/uzbekistan/karakalpakstan/toprak-kala",
    "domain": "orientalarchitecture.com",
    "alternatives": []
  },
  "46": {
    "url": "https://karakalpakstan.travel/data/uploads/00_media/2025/may/mizdaxkan/photo_2025-06-10_09-43-20.jpg",
    "source": "https://karakalpakstan.travel/media-and-resources/media-and-resources-32/",
    "domain": "karakalpakstan.travel",
    "alternatives": []
  },
  "47": {
    "url": "https://silkadv.com/sites/default/files/Uzbekistan/Pamytniki/Shahrisabz/Kok_Gumbez/0_1_IMG_8427-min.JPG",
    "source": "https://silkadv.com/en/content/kok-gumbaz-mosque",
    "domain": "silkadv.com",
    "alternatives": [
      {
        "url": "https://extraguide.ru/images/t/c37d96d0ae74ef54b1b6c88a09b3022769f6c2b9.jpg",
        "source": "https://extraguide.ru/uzbekistan/samarkand/excursion-120101/",
        "domain": "extraguide.ru"
      }
    ]
  },
  "48": {
    "url": "https://www.advantour.com/img/uzbekistan/shakhrisabz/dor-ut-tilovat.jpg",
    "source": "https://www.advantour.com/uzbekistan/shakhrisabz/doruttilovat.htm",
    "domain": "advantour.com",
    "alternatives": []
  },
  "49": {
    "url": "https://d36tnp772eyphs.cloudfront.net/blogs/1/2019/05/Kukeldash-Madrasah-a-medieval-madrasa-in-Tashkent-Uzbekistan.jpg",
    "source": "https://matadornetwork.com/read/best-architecture-tashkent-subway-uzbekistan/",
    "domain": "matadornetwork.com",
    "alternatives": []
  },
  "50": {
    "url": "https://tourism.mdis.uz/uploads/news/68a4056e28c6ad01ea9ccb9cd158936c.jpg",
    "source": "https://tourism.mdis.uz/en/news/mdist-business-and-tourism-development-unit-staff-visit-parpi-ota-shrine-in-ohangaron-district",
    "domain": "tourism.mdis.uz",
    "alternatives": [
      {
        "url": "https://images.mindtrip.ai/attractions/5e64/2b0f/8f19/6df0/03b7/ab31/0164/1875",
        "source": "https://mindtrip.ai/attraction/uzbekistan/parpi-ota-ziyoratgohi/at-AMCXkIF4",
        "domain": "mindtrip.ai"
      },
      {
        "url": "https://tourism.mdis.uz/uploads/news/c57b80ea3540207b5386bff720dd26ce.jpg",
        "source": "https://tourism.mdis.uz/en/news/mdist-business-and-tourism-development-unit-staff-visit-parpi-ota-shrine-in-ohangaron-district",
        "domain": "tourism.mdis.uz"
      },
      {
        "url": "https://cdn.uza.uz/2024/03/30/12/32/ewthl7xDSjeUYbXPk0tyLTprzxKdYtXM_normal.jpg",
        "source": "https://uza.uz/ru/posts/parpi-ota-ziyoratgohi-obodonlashtiriladi_584343",
        "domain": "uza.uz"
      }
    ]
  },
  "51": {
    "url": "https://image.gazetevatan.com/i/gazetevatan/75/850x0/683ecb1e536e82bcd1c10e5c.jpg",
    "source": "https://www.gazetevatan.com/galeri/turk-arkeloglar-ozbekistanda-kazi-calismalari-yapiyor-2282069",
    "domain": "gazetevatan.com",
    "alternatives": [
      {
        "url": "https://storage.buzb.uz/image/2025/6/4/f5990e1f-fcfc-4a15-8c5e-5280978a0af5upload-n3-pic4_zoom-1500x1500-22675.jpg",
        "source": "https://buzb.uz/en/news/archaeologists-found-artifacts-from-the-timurid-era-near-tashkent",
        "domain": "buzb.uz"
      },
      {
        "url": "https://storage.academy.uz/source/1/news/1/photo_2025-06-15_19-16-02%20%283%29.jpg",
        "source": "https://www.academy.uz/uz/news/shohruxiya-yodgorligi",
        "domain": "academy.uz"
      },
      {
        "url": "https://www.arkeolojisanat.com/upload/data/images/blog/3_93.jpeg",
        "source": "https://www.arkeolojisanat.com/shop/blog/ozbekistandaki-sahruhiye-kazilarinda-saray-kalintilari-bulundu_3_1434217.html",
        "domain": "arkeolojisanat.com"
      }
    ]
  }
}
;
const GALLERY={
  "0": [
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/c/cb/20230615_Samarkand027.jpg/960px-20230615_Samarkand027.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:20230615_Samarkand027.jpg",
      "title": "20230615 Samarkand027.jpg",
      "author": "Jean Housen",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/c/cb/20230615_Samarkand027.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/d/de/20230615_Samarkand117.jpg/960px-20230615_Samarkand117.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:20230615_Samarkand117.jpg",
      "title": "20230615 Samarkand117.jpg",
      "author": "Jean Housen",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/d/de/20230615_Samarkand117.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/1/1e/Decorated_walls_of_Registan_Square_in_Samarkand%2C_Uzbekistan_-_01.jpg/960px-Decorated_walls_of_Registan_Square_in_Samarkand%2C_Uzbekistan_-_01.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:Decorated_walls_of_Registan_Square_in_Samarkand,_Uzbekistan_-_01.jpg",
      "title": "Decorated walls of Registan Square in Samarkand, Uzbekistan - 01.jpg",
      "author": "Koshkinhome",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/1/1e/Decorated_walls_of_Registan_Square_in_Samarkand%2C_Uzbekistan_-_01.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/d/dd/Decorated_walls_of_Registan_Square_in_Samarkand%2C_Uzbekistan_-_02.jpg/960px-Decorated_walls_of_Registan_Square_in_Samarkand%2C_Uzbekistan_-_02.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:Decorated_walls_of_Registan_Square_in_Samarkand,_Uzbekistan_-_02.jpg",
      "title": "Decorated walls of Registan Square in Samarkand, Uzbekistan - 02.jpg",
      "author": "Koshkinhome",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/d/dd/Decorated_walls_of_Registan_Square_in_Samarkand%2C_Uzbekistan_-_02.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/0/0b/Decorated_walls_of_Registan_Square_in_Samarkand%2C_Uzbekistan_-_03.jpg/960px-Decorated_walls_of_Registan_Square_in_Samarkand%2C_Uzbekistan_-_03.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:Decorated_walls_of_Registan_Square_in_Samarkand,_Uzbekistan_-_03.jpg",
      "title": "Decorated walls of Registan Square in Samarkand, Uzbekistan - 03.jpg",
      "author": "Koshkinhome",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/0/0b/Decorated_walls_of_Registan_Square_in_Samarkand%2C_Uzbekistan_-_03.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/6/6e/Decorated_walls_of_Registan_Square_in_Samarkand%2C_Uzbekistan_-_04.jpg/960px-Decorated_walls_of_Registan_Square_in_Samarkand%2C_Uzbekistan_-_04.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:Decorated_walls_of_Registan_Square_in_Samarkand,_Uzbekistan_-_04.jpg",
      "title": "Decorated walls of Registan Square in Samarkand, Uzbekistan - 04.jpg",
      "author": "Koshkinhome",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/6/6e/Decorated_walls_of_Registan_Square_in_Samarkand%2C_Uzbekistan_-_04.jpg"
    }
  ],
  "16": [
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/3/32/Brick_domes_and_walls_of_Shah-i_Zinda_Samarkand.jpg/960px-Brick_domes_and_walls_of_Shah-i_Zinda_Samarkand.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:Brick_domes_and_walls_of_Shah-i_Zinda_Samarkand.jpg",
      "title": "Brick domes and walls of Shah-i Zinda Samarkand.jpg",
      "author": "Panpanchik",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/3/32/Brick_domes_and_walls_of_Shah-i_Zinda_Samarkand.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/2/20/Brick_structures_and_domes_with_visitors_at_Shah-i_Zinda_Samarkand.jpg/960px-Brick_structures_and_domes_with_visitors_at_Shah-i_Zinda_Samarkand.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:Brick_structures_and_domes_with_visitors_at_Shah-i_Zinda_Samarkand.jpg",
      "title": "Brick structures and domes with visitors at Shah-i Zinda Samarkand.jpg",
      "author": "Panpanchik",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/2/20/Brick_structures_and_domes_with_visitors_at_Shah-i_Zinda_Samarkand.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/2/22/Domes_and_tilework_decoration_of_mausoleums_at_Shah-i_Zinda_Samarkand.jpg/960px-Domes_and_tilework_decoration_of_mausoleums_at_Shah-i_Zinda_Samarkand.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:Domes_and_tilework_decoration_of_mausoleums_at_Shah-i_Zinda_Samarkand.jpg",
      "title": "Domes and tilework decoration of mausoleums at Shah-i Zinda Samarkand.jpg",
      "author": "Panpanchik",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/2/22/Domes_and_tilework_decoration_of_mausoleums_at_Shah-i_Zinda_Samarkand.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/c/cd/Domes_and_tilework_of_mausoleums_at_Shah-i_Zinda_Samarkand.jpg/960px-Domes_and_tilework_of_mausoleums_at_Shah-i_Zinda_Samarkand.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:Domes_and_tilework_of_mausoleums_at_Shah-i_Zinda_Samarkand.jpg",
      "title": "Domes and tilework of mausoleums at Shah-i Zinda Samarkand.jpg",
      "author": "Panpanchik",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/c/cd/Domes_and_tilework_of_mausoleums_at_Shah-i_Zinda_Samarkand.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/c/c1/Geometric_mosaic_and_tilework_panel_detail_at_Shah-i_Zinda_Samarkand.jpg/960px-Geometric_mosaic_and_tilework_panel_detail_at_Shah-i_Zinda_Samarkand.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:Geometric_mosaic_and_tilework_panel_detail_at_Shah-i_Zinda_Samarkand.jpg",
      "title": "Geometric mosaic and tilework panel detail at Shah-i Zinda Samarkand.jpg",
      "author": "Panpanchik",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/c/c1/Geometric_mosaic_and_tilework_panel_detail_at_Shah-i_Zinda_Samarkand.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/e/e4/Geometric_tilework_and_calligraphy_detail_at_Shah-i_Zinda_Samarkand.jpg/960px-Geometric_tilework_and_calligraphy_detail_at_Shah-i_Zinda_Samarkand.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:Geometric_tilework_and_calligraphy_detail_at_Shah-i_Zinda_Samarkand.jpg",
      "title": "Geometric tilework and calligraphy detail at Shah-i Zinda Samarkand.jpg",
      "author": "Panpanchik",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/e/e4/Geometric_tilework_and_calligraphy_detail_at_Shah-i_Zinda_Samarkand.jpg"
    }
  ],
  "17": [
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/e/e0/20230615_Samarkand132.jpg/960px-20230615_Samarkand132.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:20230615_Samarkand132.jpg",
      "title": "20230615 Samarkand132.jpg",
      "author": "Jean Housen",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/e/e0/20230615_Samarkand132.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/0/07/20230615_Samarkand134.jpg/960px-20230615_Samarkand134.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:20230615_Samarkand134.jpg",
      "title": "20230615 Samarkand134.jpg",
      "author": "Jean Housen",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/0/07/20230615_Samarkand134.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/9/9e/500px_photo_%2856183838%29.jpeg/960px-500px_photo_%2856183838%29.jpeg",
      "source": "https://commons.wikimedia.org/wiki/File:500px_photo_(56183838).jpeg",
      "title": "500px photo (56183838).jpeg",
      "author": "Christoph Höhn",
      "license": "CC BY-SA 3.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/3.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/9/9e/500px_photo_%2856183838%29.jpeg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/9/9f/Amir_Temur_maqbara_majmuasining_umumiy_ko%E2%80%98rinshi.jpg/960px-Amir_Temur_maqbara_majmuasining_umumiy_ko%E2%80%98rinshi.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:Amir_Temur_maqbara_majmuasining_umumiy_ko%E2%80%98rinshi.jpg",
      "title": "Amir Temur maqbara majmuasining umumiy ko‘rinshi.jpg",
      "author": "Kamol Azzam",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/9/9f/Amir_Temur_maqbara_majmuasining_umumiy_ko%E2%80%98rinshi.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/8/89/Amir_Temur_maqbarasi_%28ichki_gumbaz%29.jpg/960px-Amir_Temur_maqbarasi_%28ichki_gumbaz%29.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:Amir_Temur_maqbarasi_(ichki_gumbaz).jpg",
      "title": "Amir Temur maqbarasi (ichki gumbaz).jpg",
      "author": "Mrshaxas",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/8/89/Amir_Temur_maqbarasi_%28ichki_gumbaz%29.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/e/e2/Amir_Temur_maqbarasi_01.jpg/960px-Amir_Temur_maqbarasi_01.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:Amir_Temur_maqbarasi_01.jpg",
      "title": "Amir Temur maqbarasi 01.jpg",
      "author": "Iaa2023",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/e/e2/Amir_Temur_maqbarasi_01.jpg"
    }
  ],
  "42": [
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/0/0e/Bibi_Khanym_Mosque_minaret%2C_Samarkand%2C_Uzbekistan.jpg/960px-Bibi_Khanym_Mosque_minaret%2C_Samarkand%2C_Uzbekistan.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:Bibi_Khanym_Mosque_minaret,_Samarkand,_Uzbekistan.jpg",
      "title": "Bibi Khanym Mosque minaret, Samarkand, Uzbekistan.jpg",
      "author": "26D",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/0/0e/Bibi_Khanym_Mosque_minaret%2C_Samarkand%2C_Uzbekistan.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/d/d1/Bibi_khonym11.jpg/960px-Bibi_khonym11.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:Bibi_khonym11.jpg",
      "title": "Bibi khonym11.jpg",
      "author": "Nassima Chahboun",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/d/d1/Bibi_khonym11.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/8/8f/Bibi_khonym14.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:Bibi_khonym14.jpg",
      "title": "Bibi khonym14.jpg",
      "author": "Nassima Chahboun",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/thumb/8/8f/Bibi_khonym14.jpg/960px-Bibi_khonym14.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/3/3e/Bibi_khonym15.jpg/960px-Bibi_khonym15.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:Bibi_khonym15.jpg",
      "title": "Bibi khonym15.jpg",
      "author": "Nassima Chahboun",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/3/3e/Bibi_khonym15.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/9/95/Bibi_khonym17.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:Bibi_khonym17.jpg",
      "title": "Bibi khonym17.jpg",
      "author": "Nassima Chahboun",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/thumb/9/95/Bibi_khonym17.jpg/960px-Bibi_khonym17.jpg"
    },
    {
      "url": "https://s3.travelanswer.ru/uploads/places/uzbekistan/samarkand/chijsywab7kytt8rnhlpoyofdxe/9.jpg",
      "source": "https://travelanswer.ru/places/sobornaya-mechety-bibi-hanum.html",
      "title": "Bibi-Khanym Mosque Lattice Entrance",
      "author": "travelanswer.ru",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    }
  ],
  "2": [
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/5/5d/Uzbek_Bukhara_Poi-Kalyan_Ensemble_%2826224395840%29.jpg/960px-Uzbek_Bukhara_Poi-Kalyan_Ensemble_%2826224395840%29.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:Uzbek_Bukhara_Poi-Kalyan_Ensemble_(26224395840).jpg",
      "title": "Uzbek Bukhara Poi-Kalyan Ensemble (26224395840).jpg",
      "author": "Lesley Parker from Sydney, Australia",
      "license": "CC BY 2.0",
      "licenseUrl": "https://creativecommons.org/licenses/by/2.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/5/5d/Uzbek_Bukhara_Poi-Kalyan_Ensemble_%2826224395840%29.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/1/12/Poi_Kalon_tarixiy_maydoni.png/960px-Poi_Kalon_tarixiy_maydoni.png",
      "source": "https://commons.wikimedia.org/wiki/File:Poi_Kalon_tarixiy_maydoni.png",
      "title": "Poi Kalon tarixiy maydoni.png",
      "author": "AIDEPCUL",
      "license": "CC BY 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/1/12/Poi_Kalon_tarixiy_maydoni.png"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/c/cb/Bukhara_poi_kalon.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail_unscaled",
      "source": "https://commons.wikimedia.org/wiki/File:Bukhara_poi_kalon.jpg",
      "title": "Bukhara poi kalon.jpg",
      "author": "",
      "license": "CC SA 1.0",
      "licenseUrl": "http://creativecommons.org/licenses/sa/1.0/"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/f/f2/Woman_in_traditional_Uzbek_long_adras_dress_%28Po-i-Kalyan_complex%2C_2025_Buhara%29.jpg/960px-Woman_in_traditional_Uzbek_long_adras_dress_%28Po-i-Kalyan_complex%2C_2025_Buhara%29.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:Woman_in_traditional_Uzbek_long_adras_dress_(Po-i-Kalyan_complex,_2025_Buhara).jpg",
      "title": "Woman in traditional Uzbek long adras dress (Po-i-Kalyan complex, 2025 Buhara).jpg",
      "author": "Petar Milošević",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/f/f2/Woman_in_traditional_Uzbek_long_adras_dress_%28Po-i-Kalyan_complex%2C_2025_Buhara%29.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/3/3f/Poi_Kalon_Ensemble%2C_Bukhara_%284933989373%29.jpg/960px-Poi_Kalon_Ensemble%2C_Bukhara_%284933989373%29.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:Poi_Kalon_Ensemble,_Bukhara_(4933989373).jpg",
      "title": "Poi Kalon Ensemble, Bukhara (4933989373).jpg",
      "author": "Fulvio Spada from Torino, Italy",
      "license": "CC BY-SA 2.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/2.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/3/3f/Poi_Kalon_Ensemble%2C_Bukhara_%284933989373%29.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/d/dc/2011_%D0%90rch_in_Madrasah_of_Abdoul_Aziz_Khan%2C_Bukhara_6352771731.jpg/960px-2011_%D0%90rch_in_Madrasah_of_Abdoul_Aziz_Khan%2C_Bukhara_6352771731.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:2011_%D0%90rch_in_Madrasah_of_Abdoul_Aziz_Khan,_Bukhara_6352771731.jpg",
      "title": "2011 Аrch in Madrasah of Abdoul Aziz Khan, Bukhara 6352771731.jpg",
      "author": "Tim Griffin",
      "license": "CC BY-SA 2.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/2.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/d/dc/2011_%D0%90rch_in_Madrasah_of_Abdoul_Aziz_Khan%2C_Bukhara_6352771731.jpg"
    }
  ],
  "43": [
    {
      "url": "https://www.bukharamuseums.uz/images/bukhara-museum/photos/arc/15468.jpg",
      "source": "https://www.bukharamuseums.uz/uz/muzei-haqida",
      "title": "Ark Fortress Museum Entrance",
      "author": "www.bukharamuseums.uz",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://4traveler.me/sites/default/files/user_images/travel/uzbekistan/buhara/2023/buhara_shuhov/DSC07066.jpg",
      "source": "https://4traveler.me/en/travel/bukhara/shukhov-water-tower-bukhara",
      "title": "Ark Citadel Entrance in Bukhara",
      "author": "4traveler.me",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://opis-cdn.tinkoffjournal.ru/mercury/31-faq-uzbekistan.fedhags6p8zw..jpg",
      "source": "https://t-j.ru/faq-uzbekistan/",
      "title": "Ark Fortress Gate in Bukhara",
      "author": "t-j.ru",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://static.wixstatic.com/media/e63545_58bc4696bb6949bbac9052f73822ccbf~mv2.jpg/v1/fill/w_980%2Ch_1307%2Cal_c%2Cq_85%2Cusm_0.66_1.00_0.01%2Cenc_avif%2Cquality_auto/e63545_58bc4696bb6949bbac9052f73822ccbf~mv2.jpg",
      "source": "https://cgmurray95.wixsite.com/wanderingineurasia/post/my-walking-tour-of-bukhara",
      "title": "Bukhara Citadel Gate and Courtyard",
      "author": "cgmurray95.wixsite.com",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://podrobno.uz/upload/iblock/111/Bez_nazvaniya_1_.jpg",
      "source": "https://podrobno.uz/cat/obchestvo/zhiteli-bukhary-prosyat-vlasti-peresmotret-reshenie-o-prevrashchenii-mecheti-dzhami-v-muzey/",
      "title": "Interior of the Jami Mosque Museum in Bukhara",
      "author": "podrobno.uz",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/6/69/Ark_of_Bukhara_2023.9.jpg/2560px-Ark_of_Bukhara_2023.9.jpg",
      "source": "https://commons.wikimedia.org/wiki/File%3AArk_of_Bukhara_2023.9.jpg",
      "title": "Ark of Bukhara Entrance",
      "author": "commons.wikimedia.org",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": "",
      "original": "https://upload.wikimedia.org/wikipedia/commons/6/69/Ark_of_Bukhara_2023.9.jpg"
    }
  ],
  "44": [
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/e/e2/20230610_Boukhara020.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:20230610_Boukhara020.jpg",
      "title": "20230610 Boukhara020.jpg",
      "author": "Jean Housen",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/thumb/e/e2/20230610_Boukhara020.jpg/960px-20230610_Boukhara020.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/d/d9/20230610_Boukhara021.jpg/960px-20230610_Boukhara021.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:20230610_Boukhara021.jpg",
      "title": "20230610 Boukhara021.jpg",
      "author": "Jean Housen",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/d/d9/20230610_Boukhara021.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/7/78/20230610_Boukhara022.jpg/960px-20230610_Boukhara022.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:20230610_Boukhara022.jpg",
      "title": "20230610 Boukhara022.jpg",
      "author": "Jean Housen",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/7/78/20230610_Boukhara022.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/5/57/20230610_Boukhara023.jpg/960px-20230610_Boukhara023.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:20230610_Boukhara023.jpg",
      "title": "20230610 Boukhara023.jpg",
      "author": "Jean Housen",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/5/57/20230610_Boukhara023.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/3/32/20230610_Boukhara024.jpg/960px-20230610_Boukhara024.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:20230610_Boukhara024.jpg",
      "title": "20230610 Boukhara024.jpg",
      "author": "Jean Housen",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/3/32/20230610_Boukhara024.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/5/5d/20230610_Boukhara025.jpg/960px-20230610_Boukhara025.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:20230610_Boukhara025.jpg",
      "title": "20230610 Boukhara025.jpg",
      "author": "Jean Housen",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/5/5d/20230610_Boukhara025.jpg"
    }
  ],
  "21": [
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/e/e0/45_Lab-i_Hauz_complex_1811_mND.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:45_Lab-i_Hauz_complex_1811_mND.jpg",
      "title": "45 Lab-i Hauz complex 1811 mND.jpg",
      "author": "BeshevI",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/thumb/e/e0/45_Lab-i_Hauz_complex_1811_mND.jpg/960px-45_Lab-i_Hauz_complex_1811_mND.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/9/90/45_Lab-i_Hauz_complex_1812_mND.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:45_Lab-i_Hauz_complex_1812_mND.jpg",
      "title": "45 Lab-i Hauz complex 1812 mND.jpg",
      "author": "BeshevI",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/thumb/9/90/45_Lab-i_Hauz_complex_1812_mND.jpg/960px-45_Lab-i_Hauz_complex_1812_mND.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/a/ad/45_Lab-i_Hauz_complex_1814_mK.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:45_Lab-i_Hauz_complex_1814_mK.jpg",
      "title": "45 Lab-i Hauz complex 1814 mK.jpg",
      "author": "BeshevI",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/thumb/a/ad/45_Lab-i_Hauz_complex_1814_mK.jpg/960px-45_Lab-i_Hauz_complex_1814_mK.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/c/c1/45_Lab-i_Hauz_complex_1810.jpg/960px-45_Lab-i_Hauz_complex_1810.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:45_Lab-i_Hauz_complex_1810.jpg",
      "title": "45 Lab-i Hauz complex 1810.jpg",
      "author": "BeshevI",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/c/c1/45_Lab-i_Hauz_complex_1810.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/c/c4/45_Lab-i_Hauz_complex_1813_mK.jpg/960px-45_Lab-i_Hauz_complex_1813_mK.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:45_Lab-i_Hauz_complex_1813_mK.jpg",
      "title": "45 Lab-i Hauz complex 1813 mK.jpg",
      "author": "BeshevI",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/c/c4/45_Lab-i_Hauz_complex_1813_mK.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/9/90/45_Lab-i_Hauz_complex_1815_mK.jpg/960px-45_Lab-i_Hauz_complex_1815_mK.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:45_Lab-i_Hauz_complex_1815_mK.jpg",
      "title": "45 Lab-i Hauz complex 1815 mK.jpg",
      "author": "BeshevI",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/9/90/45_Lab-i_Hauz_complex_1815_mK.jpg"
    }
  ],
  "1": [
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/6/67/%D0%A1%D1%82%D0%B5%D0%BD%D0%B0_%D0%98%D1%87%D0%B0%D0%BD-%D0%9A%D0%B0%D0%BB%D1%8B_%28Ichan-kal%E2%80%99a_devori%2C_Itchan_Kala_walls%29.jpg/960px-%D0%A1%D1%82%D0%B5%D0%BD%D0%B0_%D0%98%D1%87%D0%B0%D0%BD-%D0%9A%D0%B0%D0%BB%D1%8B_%28Ichan-kal%E2%80%99a_devori%2C_Itchan_Kala_walls%29.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:%D0%A1%D1%82%D0%B5%D0%BD%D0%B0_%D0%98%D1%87%D0%B0%D0%BD-%D0%9A%D0%B0%D0%BB%D1%8B_(Ichan-kal%E2%80%99a_devori,_Itchan_Kala_walls).jpg",
      "title": "Стена Ичан-Калы (Ichan-kal’a devori, Itchan Kala walls).jpg",
      "author": "Petar Milošević",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/6/67/%D0%A1%D1%82%D0%B5%D0%BD%D0%B0_%D0%98%D1%87%D0%B0%D0%BD-%D0%9A%D0%B0%D0%BB%D1%8B_%28Ichan-kal%E2%80%99a_devori%2C_Itchan_Kala_walls%29.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/d/d2/Konya_Ark_towers_%28%D0%A6%D0%B8%D1%82%D0%B0%D0%B4%D0%B5%D0%BB%D1%8C_%D0%9A%D1%83%D0%BD%D1%8F-%D0%90%D1%80%D0%BA%2C_Ko%CA%BBhna_ark%29%2C_Itchan_Kala%2C_Khiva.jpg/960px-Konya_Ark_towers_%28%D0%A6%D0%B8%D1%82%D0%B0%D0%B4%D0%B5%D0%BB%D1%8C_%D0%9A%D1%83%D0%BD%D1%8F-%D0%90%D1%80%D0%BA%2C_Ko%CA%BBhna_ark%29%2C_Itchan_Kala%2C_Khiva.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:Konya_Ark_towers_(%D0%A6%D0%B8%D1%82%D0%B0%D0%B4%D0%B5%D0%BB%D1%8C_%D0%9A%D1%83%D0%BD%D1%8F-%D0%90%D1%80%D0%BA,_Ko%CA%BBhna_ark),_Itchan_Kala,_Khiva.jpg",
      "title": "Konya Ark towers (Цитадель Куня-Арк, Koʻhna ark), Itchan Kala, Khiva.jpg",
      "author": "Petar Milošević",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/d/d2/Konya_Ark_towers_%28%D0%A6%D0%B8%D1%82%D0%B0%D0%B4%D0%B5%D0%BB%D1%8C_%D0%9A%D1%83%D0%BD%D1%8F-%D0%90%D1%80%D0%BA%2C_Ko%CA%BBhna_ark%29%2C_Itchan_Kala%2C_Khiva.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/c/cd/Itchan_Kala_west_gate.jpg/960px-Itchan_Kala_west_gate.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:Itchan_Kala_west_gate.jpg",
      "title": "Itchan Kala west gate.jpg",
      "author": "Bgag",
      "license": "CC0",
      "licenseUrl": "http://creativecommons.org/publicdomain/zero/1.0/deed.en",
      "original": "https://upload.wikimedia.org/wikipedia/commons/c/cd/Itchan_Kala_west_gate.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/2/24/Itchan_Kala_wall_01.jpg/960px-Itchan_Kala_wall_01.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:Itchan_Kala_wall_01.jpg",
      "title": "Itchan Kala wall 01.jpg",
      "author": "Bgag",
      "license": "CC0",
      "licenseUrl": "http://creativecommons.org/publicdomain/zero/1.0/deed.en",
      "original": "https://upload.wikimedia.org/wikipedia/commons/2/24/Itchan_Kala_wall_01.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/7/72/Itchan_Kala_wall_02.jpg/960px-Itchan_Kala_wall_02.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:Itchan_Kala_wall_02.jpg",
      "title": "Itchan Kala wall 02.jpg",
      "author": "Bgag",
      "license": "CC0",
      "licenseUrl": "http://creativecommons.org/publicdomain/zero/1.0/deed.en",
      "original": "https://upload.wikimedia.org/wikipedia/commons/7/72/Itchan_Kala_wall_02.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/6/6d/Ota_Darvaza_aka_West_Gates%2C_Khiva_%28Ota_Darvaza%2C_%D0%90%D1%82%D0%B0-%D0%B4%D0%B0%D1%80%D0%B2%D0%B0%D0%B7%D0%B0%29.jpg/960px-Ota_Darvaza_aka_West_Gates%2C_Khiva_%28Ota_Darvaza%2C_%D0%90%D1%82%D0%B0-%D0%B4%D0%B0%D1%80%D0%B2%D0%B0%D0%B7%D0%B0%29.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:Ota_Darvaza_aka_West_Gates,_Khiva_(Ota_Darvaza,_%D0%90%D1%82%D0%B0-%D0%B4%D0%B0%D1%80%D0%B2%D0%B0%D0%B7%D0%B0).jpg",
      "title": "Ota Darvaza aka West Gates, Khiva (Ota Darvaza, Ата-дарваза).jpg",
      "author": "Petar Milošević",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/6/6d/Ota_Darvaza_aka_West_Gates%2C_Khiva_%28Ota_Darvaza%2C_%D0%90%D1%82%D0%B0-%D0%B4%D0%B0%D1%80%D0%B2%D0%B0%D0%B7%D0%B0%29.jpg"
    }
  ],
  "22": [
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/a/af/20230608_Khiva035.jpg/960px-20230608_Khiva035.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:20230608_Khiva035.jpg",
      "title": "20230608 Khiva035.jpg",
      "author": "Jean Housen",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/a/af/20230608_Khiva035.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/5/5a/20230608_Khiva039.jpg/960px-20230608_Khiva039.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:20230608_Khiva039.jpg",
      "title": "20230608 Khiva039.jpg",
      "author": "Jean Housen",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/5/5a/20230608_Khiva039.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/1/1b/20230608_Khiva070.jpg/960px-20230608_Khiva070.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:20230608_Khiva070.jpg",
      "title": "20230608 Khiva070.jpg",
      "author": "Jean Housen",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/1/1b/20230608_Khiva070.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/e/ef/20230608_Khiva007.jpg/960px-20230608_Khiva007.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:20230608_Khiva007.jpg",
      "title": "20230608 Khiva007.jpg",
      "author": "Jean Housen",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/e/ef/20230608_Khiva007.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/1/17/20230608_Khiva028.jpg/960px-20230608_Khiva028.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:20230608_Khiva028.jpg",
      "title": "20230608 Khiva028.jpg",
      "author": "Jean Housen",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/1/17/20230608_Khiva028.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/e/e1/20230608_Khiva091.jpg/960px-20230608_Khiva091.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:20230608_Khiva091.jpg",
      "title": "20230608 Khiva091.jpg",
      "author": "Jean Housen",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/e/e1/20230608_Khiva091.jpg"
    }
  ],
  "23": [
    {
      "url": "https://cdn.elebase.io/173fe953-8a63-4a8a-8ca3-1bacb56d78a5/35c8164f-8861-4f1f-b876-138e52d7930c-shutterstock_2090279758.jpg?q=75",
      "source": "https://visitworldheritage.com/en/eu/juma-mosque/fb97900e-46b6-40e1-bb44-6209a665980b",
      "title": "Juma Mosque’s Enchanted Wooden Hall",
      "author": "visitworldheritage.com",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://www.advantour.com/img/uzbekistan/khiva/djuma-mosque1.jpg",
      "source": "https://www.advantour.com/uzbekistan/khiva/jumamosque.htm",
      "title": "Juma Mosque Interior in Khiva",
      "author": "www.advantour.com",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://assets.st-note.com/img/1758290504-ZpgMNK9wk1QGm4uEHf6adlPB.jpg?width=1200",
      "source": "https://note.com/dhammind/n/nb507e6ab2474",
      "title": "Juma Mosque Interior in Khiva",
      "author": "note.com",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://www.lavanguardia.com/files/content_image_mobile_filter/uploads/2023/10/09/6523e82bf00ba.png",
      "source": "https://www.lavanguardia.com/participacion/las-fotos-de-los-lectores/20231009/9287236/arte-columnas-mezquita-juma.html",
      "title": "Juma Mosque’s Carved Wooden Columns",
      "author": "www.lavanguardia.com",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/1/15/Juma_Mosque_%28Khiva%29_01.jpg",
      "source": "https://commons.wikimedia.org/wiki/File%3AJuma_Mosque_%28Khiva%29_01.jpg",
      "title": "Juma Mosque Prayer Hall",
      "author": "commons.wikimedia.org",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://tourcentralasia.com/wp-content/uploads/2023/12/Khiva-Juma-Mosque-Wooden-Beams-1024x768.jpeg",
      "source": "https://tourcentralasia.com/uzbekistan/things-to-do-in-khiva/",
      "title": "Khiva’s Juma Mosque Wooden Interior",
      "author": "tourcentralasia.com",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    }
  ],
  "24": [
    {
      "url": "https://cdn.elebase.io/173fe953-8a63-4a8a-8ca3-1bacb56d78a5/c94fc800-4022-41ab-bda0-ab6dac930649-shutterstock_2131657253.jpg?q=75",
      "source": "https://visitworldheritage.com/en/eu/tash-hauli-palace/0d424bbc-7087-4dff-acc3-83da8d6e4538",
      "title": "Tash Hauli Palace Tilework and Architecture",
      "author": "visitworldheritage.com",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://extraguide.ru/images/pthumb/blog/2023/07-01-ilm8u4-dvorets-tash-hauli.cd9f7e96.jpg",
      "source": "https://extraguide.ru/uzbekistan/khiva/sights/",
      "title": "Tash Hauli Palace Courtyard",
      "author": "extraguide.ru",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://res.cloudinary.com/enchanting/q_70%2Cf_auto%2Cw_1000%2Ch_800%2Cc_fit/hj-web/2024/11/Uzbekistan-historical-city-of-Khiva-the-courtyard-of-the-Tach-Khaouli-Palace-shutterstock_2096115427-1.jpg",
      "source": "https://www.hayesandjarvis.co.uk/holidays/uzbekistan",
      "title": "Tash Khauli Palace Courtyard",
      "author": "www.hayesandjarvis.co.uk",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://cdn.prod.rexby.com/image/d073eec98cd74540a2cfdba9234d1977?format=webp&height=1350&quality=80&width=1080",
      "source": "https://www.rexby.com/duevaligieinviaggio/ttd/exquisite-palace",
      "title": "Tash Khauli Palace Interior",
      "author": "www.rexby.com",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://opis-cdn.tinkoffjournal.ru/mercury/39-faq-uzbekistan.6dh6m1ntitzc..jpg",
      "source": "https://t-j.ru/faq-uzbekistan/",
      "title": "Tash‑Hauli Palace Courtyard",
      "author": "t-j.ru",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://silkadv.com/sites/default/files/Uzbekistan/Pamytniki/Khiva/Tash_Hauli/0_3_26.10_%28164%29-min.JPG",
      "source": "https://silkadv.com/en/content/palace-tash-hauli-khiva",
      "title": "Tash Hauli Palace Courtyard",
      "author": "silkadv.com",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://east.totalarch.com/sites/default/files/gallery/tosh-hovli-00.jpg",
      "source": "https://east.totalarch.com/universal_history_of_architecture/central_asia_18_19_century",
      "title": "Tash‑hauli’s Carved Column and Tilework",
      "author": "east.totalarch.com",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    }
  ],
  "3": [
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/e/e0/20230614_029_Shahrisabz.jpg/960px-20230614_029_Shahrisabz.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:20230614_029_Shahrisabz.jpg",
      "title": "20230614 029 Shahrisabz.jpg",
      "author": "Jean Housen",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/e/e0/20230614_029_Shahrisabz.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/0/0c/Ak_Sarai_palace.JPG/960px-Ak_Sarai_palace.JPG",
      "source": "https://commons.wikimedia.org/wiki/File:Ak_Sarai_palace.JPG",
      "title": "Ak Sarai palace.JPG",
      "author": "Erik Albers",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/0/0c/Ak_Sarai_palace.JPG"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/c/cc/Ak_Serai_Palace%2C_Shakhrisabz_%28490496%29.jpg/960px-Ak_Serai_Palace%2C_Shakhrisabz_%28490496%29.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:Ak_Serai_Palace,_Shakhrisabz_(490496).jpg",
      "title": "Ak Serai Palace, Shakhrisabz (490496).jpg",
      "author": "upyernoz from Haverford, USA",
      "license": "CC BY 2.0",
      "licenseUrl": "https://creativecommons.org/licenses/by/2.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/c/cc/Ak_Serai_Palace%2C_Shakhrisabz_%28490496%29.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/a/aa/Ak-Saray_Palace_-_55474295221.jpg/960px-Ak-Saray_Palace_-_55474295221.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:Ak-Saray_Palace_-_55474295221.jpg",
      "title": "Ak-Saray Palace - 55474295221.jpg",
      "author": "xiquinhosilva",
      "license": "CC BY 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/a/aa/Ak-Saray_Palace_-_55474295221.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/3/3c/Ak-Saray_Palace_-_55474688145.jpg/960px-Ak-Saray_Palace_-_55474688145.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:Ak-Saray_Palace_-_55474688145.jpg",
      "title": "Ak-Saray Palace - 55474688145.jpg",
      "author": "xiquinhosilva",
      "license": "CC BY 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/3/3c/Ak-Saray_Palace_-_55474688145.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/c/c4/Ak-Saray_Palace.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail_unscaled",
      "source": "https://commons.wikimedia.org/wiki/File:Ak-Saray_Palace.jpg",
      "title": "Ak-Saray Palace.jpg",
      "author": "ShNajimova",
      "license": "CC BY 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by/4.0"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/f/ff/Aks_tasvir._Oqsaroy_majmuasi_maydoni_hududidagi_etnik_bozor_va_Oqsaroy.jpg/960px-Aks_tasvir._Oqsaroy_majmuasi_maydoni_hududidagi_etnik_bozor_va_Oqsaroy.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:Aks_tasvir._Oqsaroy_majmuasi_maydoni_hududidagi_etnik_bozor_va_Oqsaroy.jpg",
      "title": "Aks tasvir. Oqsaroy majmuasi maydoni hududidagi etnik bozor va Oqsaroy.jpg",
      "author": "RuslanAkhmedov",
      "license": "CC BY 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/f/ff/Aks_tasvir._Oqsaroy_majmuasi_maydoni_hududidagi_etnik_bozor_va_Oqsaroy.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/a/a7/Eski_Oq_Saroy.jpg/960px-Eski_Oq_Saroy.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:Eski_Oq_Saroy.jpg",
      "title": "Eski Oq Saroy.jpg",
      "author": "Mubinabonu ibragimova",
      "license": "CC0",
      "licenseUrl": "http://creativecommons.org/publicdomain/zero/1.0/deed.en",
      "original": "https://upload.wikimedia.org/wikipedia/commons/a/a7/Eski_Oq_Saroy.jpg"
    }
  ],
  "47": [
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/7/74/Kok-Gumbaz_mosque_in_Qarshi%2C_front_view.jpg/960px-Kok-Gumbaz_mosque_in_Qarshi%2C_front_view.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:Kok-Gumbaz_mosque_in_Qarshi,_front_view.jpg",
      "title": "Kok-Gumbaz mosque in Qarshi, front view.jpg",
      "author": "Darvaza",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/7/74/Kok-Gumbaz_mosque_in_Qarshi%2C_front_view.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/9/92/Kok-Gumbaz_mosque_in_Qarshi%2C_the_inner_part.jpg/960px-Kok-Gumbaz_mosque_in_Qarshi%2C_the_inner_part.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:Kok-Gumbaz_mosque_in_Qarshi,_the_inner_part.jpg",
      "title": "Kok-Gumbaz mosque in Qarshi, the inner part.jpg",
      "author": "Darvaza",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/9/92/Kok-Gumbaz_mosque_in_Qarshi%2C_the_inner_part.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/8/8a/Kok-Gumbaz_mosque_in_Qarshi%2C_view_from_the_yard.jpg/960px-Kok-Gumbaz_mosque_in_Qarshi%2C_view_from_the_yard.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:Kok-Gumbaz_mosque_in_Qarshi,_view_from_the_yard.jpg",
      "title": "Kok-Gumbaz mosque in Qarshi, view from the yard.jpg",
      "author": "Darvaza",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/8/8a/Kok-Gumbaz_mosque_in_Qarshi%2C_view_from_the_yard.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/5/54/Kok-Gumbaz_mosque_in_Qarshi%2C_view_from_the_north-east.jpg/960px-Kok-Gumbaz_mosque_in_Qarshi%2C_view_from_the_north-east.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:Kok-Gumbaz_mosque_in_Qarshi,_view_from_the_north-east.jpg",
      "title": "Kok-Gumbaz mosque in Qarshi, view from the north-east.jpg",
      "author": "Darvaza",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/5/54/Kok-Gumbaz_mosque_in_Qarshi%2C_view_from_the_north-east.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/4/49/Kok-Gumbaz_mosque_in_Qarshi%2C_view_from_the_north.jpg/960px-Kok-Gumbaz_mosque_in_Qarshi%2C_view_from_the_north.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:Kok-Gumbaz_mosque_in_Qarshi,_view_from_the_north.jpg",
      "title": "Kok-Gumbaz mosque in Qarshi, view from the north.jpg",
      "author": "Darvaza",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/4/49/Kok-Gumbaz_mosque_in_Qarshi%2C_view_from_the_north.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/b/b6/Kok-gumbaz_mosque_Qarshi01.jpg/960px-Kok-gumbaz_mosque_Qarshi01.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:Kok-gumbaz_mosque_Qarshi01.jpg",
      "title": "Kok-gumbaz mosque Qarshi01.jpg",
      "author": "Hylgeriak / Wikipedia",
      "license": "CC BY-SA 3.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/3.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/b/b6/Kok-gumbaz_mosque_Qarshi01.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/6/66/Kok-gumbaz_mosque_Qarshi02.jpg/960px-Kok-gumbaz_mosque_Qarshi02.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:Kok-gumbaz_mosque_Qarshi02.jpg",
      "title": "Kok-gumbaz mosque Qarshi02.jpg",
      "author": "Hylgeriak / Wikipedia",
      "license": "CC BY-SA 3.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/3.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/6/66/Kok-gumbaz_mosque_Qarshi02.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/0/0e/Kuk_Gumbaz_mosque_entrance_gate.jpg/960px-Kuk_Gumbaz_mosque_entrance_gate.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:Kuk_Gumbaz_mosque_entrance_gate.jpg",
      "title": "Kuk Gumbaz mosque entrance gate.jpg",
      "author": "Mrjavokh1r",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/0/0e/Kuk_Gumbaz_mosque_entrance_gate.jpg"
    }
  ],
  "48": [
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/f/f6/Dorut_Tilovat_2.jpg/960px-Dorut_Tilovat_2.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:Dorut_Tilovat_2.jpg",
      "title": "Dorut Tilovat 2.jpg",
      "author": "Marat Nadjibaev",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/f/f6/Dorut_Tilovat_2.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/f/fb/Dorut_Tilovat_1.jpg/960px-Dorut_Tilovat_1.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:Dorut_Tilovat_1.jpg",
      "title": "Dorut Tilovat 1.jpg",
      "author": "Marat Nadjibaev",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/f/fb/Dorut_Tilovat_1.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/2/2b/Dorut_tilovat_majmuasidagi_quduq.jpg/960px-Dorut_tilovat_majmuasidagi_quduq.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:Dorut_tilovat_majmuasidagi_quduq.jpg",
      "title": "Dorut tilovat majmuasidagi quduq.jpg",
      "author": "Nilufar Baxronova",
      "license": "CC0",
      "licenseUrl": "http://creativecommons.org/publicdomain/zero/1.0/deed.en",
      "original": "https://upload.wikimedia.org/wikipedia/commons/2/2b/Dorut_tilovat_majmuasidagi_quduq.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/f/fd/Dorut_Tilovat_majmuasi.jpg/960px-Dorut_Tilovat_majmuasi.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:Dorut_Tilovat_majmuasi.jpg",
      "title": "Dorut Tilovat majmuasi.jpg",
      "author": "Ezma Kampir",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/f/fd/Dorut_Tilovat_majmuasi.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/4/49/Dorut_tilovat_majmuasi.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail_unscaled",
      "source": "https://commons.wikimedia.org/wiki/File:Dorut_tilovat_majmuasi.jpg",
      "title": "Dorut tilovat majmuasi.jpg",
      "author": "Qarshi.life",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/1/12/Dorut_Tilovat_majmuasidagi_quduq.jpg/960px-Dorut_Tilovat_majmuasidagi_quduq.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:Dorut_Tilovat_majmuasidagi_quduq.jpg",
      "title": "Dorut Tilovat majmuasidagi quduq.jpg",
      "author": "Ezma Kampir",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/1/12/Dorut_Tilovat_majmuasidagi_quduq.jpg"
    }
  ],
  "4": [
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/f/fa/20230607_khiva035.jpg/960px-20230607_khiva035.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:20230607_khiva035.jpg",
      "title": "20230607 khiva035.jpg",
      "author": "Jean Housen",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/f/fa/20230607_khiva035.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/4/46/20230607_khiva037.jpg/960px-20230607_khiva037.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:20230607_khiva037.jpg",
      "title": "20230607 khiva037.jpg",
      "author": "Jean Housen",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/4/46/20230607_khiva037.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/4/48/20230607_khiva038.jpg/960px-20230607_khiva038.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:20230607_khiva038.jpg",
      "title": "20230607 khiva038.jpg",
      "author": "Jean Housen",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/4/48/20230607_khiva038.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/a/a8/20230607_khiva033.jpg/960px-20230607_khiva033.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:20230607_khiva033.jpg",
      "title": "20230607 khiva033.jpg",
      "author": "Jean Housen",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/a/a8/20230607_khiva033.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/0/0a/20230607_khiva034.jpg/960px-20230607_khiva034.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:20230607_khiva034.jpg",
      "title": "20230607 khiva034.jpg",
      "author": "Jean Housen",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/0/0a/20230607_khiva034.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/6/6f/20230607_khiva036.jpg/960px-20230607_khiva036.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:20230607_khiva036.jpg",
      "title": "20230607 khiva036.jpg",
      "author": "Jean Housen",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/6/6f/20230607_khiva036.jpg"
    }
  ],
  "45": [
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/0/05/20230607_khiva096.jpg/960px-20230607_khiva096.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:20230607_khiva096.jpg",
      "title": "20230607 khiva096.jpg",
      "author": "Jean Housen",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/0/05/20230607_khiva096.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/9/91/20230607_khiva097.jpg/960px-20230607_khiva097.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:20230607_khiva097.jpg",
      "title": "20230607 khiva097.jpg",
      "author": "Jean Housen",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/9/91/20230607_khiva097.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/4/46/20230607_khiva098.jpg/960px-20230607_khiva098.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:20230607_khiva098.jpg",
      "title": "20230607 khiva098.jpg",
      "author": "Jean Housen",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/4/46/20230607_khiva098.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/3/34/20230607_khiva099.jpg/960px-20230607_khiva099.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:20230607_khiva099.jpg",
      "title": "20230607 khiva099.jpg",
      "author": "Jean Housen",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/3/34/20230607_khiva099.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/7/72/20230607_khiva100.jpg/960px-20230607_khiva100.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:20230607_khiva100.jpg",
      "title": "20230607 khiva100.jpg",
      "author": "Jean Housen",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/7/72/20230607_khiva100.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/2/28/20230607_khiva101.jpg/960px-20230607_khiva101.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:20230607_khiva101.jpg",
      "title": "20230607 khiva101.jpg",
      "author": "Jean Housen",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/2/28/20230607_khiva101.jpg"
    }
  ],
  "46": [
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/a/ad/Mazlumxan_maqbarasi_24.jpg/960px-Mazlumxan_maqbarasi_24.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:Mazlumxan_maqbarasi_24.jpg",
      "title": "Mazlumxan maqbarasi 24.jpg",
      "author": "MarjonaKhidirova",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/a/ad/Mazlumxan_maqbarasi_24.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/e/e9/Giaur_Kala_citadel_and_hill_2008.jpg/960px-Giaur_Kala_citadel_and_hill_2008.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:Giaur_Kala_citadel_and_hill_2008.jpg",
      "title": "Giaur Kala citadel and hill 2008.jpg",
      "author": "Christian Berti",
      "license": "CC BY-SA 2.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/2.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/e/e9/Giaur_Kala_citadel_and_hill_2008.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/0/0d/Jumartqassab_tepaligi_%282%29.jpg/960px-Jumartqassab_tepaligi_%282%29.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:Jumartqassab_tepaligi_(2).jpg",
      "title": "Jumartqassab tepaligi (2).jpg",
      "author": "Kagansky",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/0/0d/Jumartqassab_tepaligi_%282%29.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/4/43/Jumartqassab_tepaligi_%287%29.jpg/960px-Jumartqassab_tepaligi_%287%29.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:Jumartqassab_tepaligi_(7).jpg",
      "title": "Jumartqassab tepaligi (7).jpg",
      "author": "Kagansky",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/4/43/Jumartqassab_tepaligi_%287%29.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/e/e4/Mazlumxan_maqbarasi_08.jpg/960px-Mazlumxan_maqbarasi_08.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:Mazlumxan_maqbarasi_08.jpg",
      "title": "Mazlumxan maqbarasi 08.jpg",
      "author": "Alpasli",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/e/e4/Mazlumxan_maqbarasi_08.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/0/07/Mazlumxan_maqbarasi_21.jpg/960px-Mazlumxan_maqbarasi_21.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:Mazlumxan_maqbarasi_21.jpg",
      "title": "Mazlumxan maqbarasi 21.jpg",
      "author": "MarjonaKhidirova",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/0/07/Mazlumxan_maqbarasi_21.jpg"
    }
  ],
  "5": [
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/0/08/Khudayar_Khan_Palace%2C_Kokand%2C_Uzbekistan_%28%D0%94%D0%B2%D0%BE%D1%80%D0%B5%D1%86_%D0%A5%D1%83%D0%B4%D0%BE%D1%8F%D1%80-%D1%85%D0%B0%D0%BD%D0%B0%2C_%D0%9A%D0%BE%D0%BA%D0%B0%D0%BD%D0%B4%2C_%D0%A3%D0%B7%D0%B1%D0%B5%D0%BA%D0%B8%D1%81%D1%82%D0%B0%D0%BD%29.jpg/960px-Khudayar_Khan_Palace%2C_Kokand%2C_Uzbekistan_%28%D0%94%D0%B2%D0%BE%D1%80%D0%B5%D1%86_%D0%A5%D1%83%D0%B4%D0%BE%D1%8F%D1%80-%D1%85%D0%B0%D0%BD%D0%B0%2C_%D0%9A%D0%BE%D0%BA%D0%B0%D0%BD%D0%B4%2C_%D0%A3%D0%B7%D0%B1%D0%B5%D0%BA%D0%B8%D1%81%D1%82%D0%B0%D0%BD%29.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:Khudayar_Khan_Palace,_Kokand,_Uzbekistan_(%D0%94%D0%B2%D0%BE%D1%80%D0%B5%D1%86_%D0%A5%D1%83%D0%B4%D0%BE%D1%8F%D1%80-%D1%85%D0%B0%D0%BD%D0%B0,_%D0%9A%D0%BE%D0%BA%D0%B0%D0%BD%D0%B4,_%D0%A3%D0%B7%D0%B1%D0%B5%D0%BA%D0%B8%D1%81%D1%82%D0%B0%D0%BD).jpg",
      "title": "Khudayar Khan Palace, Kokand, Uzbekistan (Дворец Худояр-хана, Коканд, Узбекистан).jpg",
      "author": "Petar Milošević",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/0/08/Khudayar_Khan_Palace%2C_Kokand%2C_Uzbekistan_%28%D0%94%D0%B2%D0%BE%D1%80%D0%B5%D1%86_%D0%A5%D1%83%D0%B4%D0%BE%D1%8F%D1%80-%D1%85%D0%B0%D0%BD%D0%B0%2C_%D0%9A%D0%BE%D0%BA%D0%B0%D0%BD%D0%B4%2C_%D0%A3%D0%B7%D0%B1%D0%B5%D0%BA%D0%B8%D1%81%D1%82%D0%B0%D0%BD%29.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/a/aa/Khudayar_Khan_Palace%2C_Kokand_%282004-09-19%29.jpg/960px-Khudayar_Khan_Palace%2C_Kokand_%282004-09-19%29.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:Khudayar_Khan_Palace,_Kokand_(2004-09-19).jpg",
      "title": "Khudayar Khan Palace, Kokand (2004-09-19).jpg",
      "author": "upyernoz from Haverford, USA",
      "license": "CC BY 2.0",
      "licenseUrl": "https://creativecommons.org/licenses/by/2.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/a/aa/Khudayar_Khan_Palace%2C_Kokand_%282004-09-19%29.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/5/5d/Iwan_Khudayar_Khan_Palace%2C_Kokand%2C_Uzbekistan.jpg/960px-Iwan_Khudayar_Khan_Palace%2C_Kokand%2C_Uzbekistan.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:Iwan_Khudayar_Khan_Palace,_Kokand,_Uzbekistan.jpg",
      "title": "Iwan Khudayar Khan Palace, Kokand, Uzbekistan.jpg",
      "author": "Petar Milošević",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/5/5d/Iwan_Khudayar_Khan_Palace%2C_Kokand%2C_Uzbekistan.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/3/30/Palace_of_Khud%C3%A1y%C3%A1r_Kh%C3%A1n%2C_Kokand_%28%D0%94%D0%B2%D0%BE%D1%80%D0%B5%D1%86_%D0%A5%D1%83%D0%B4%D0%BE%D1%8F%D1%80-%D1%85%D0%B0%D0%BD%D0%B0%2C_Xudoyorxon_o%CA%BBrdasi%29.jpg/960px-Palace_of_Khud%C3%A1y%C3%A1r_Kh%C3%A1n%2C_Kokand_%28%D0%94%D0%B2%D0%BE%D1%80%D0%B5%D1%86_%D0%A5%D1%83%D0%B4%D0%BE%D1%8F%D1%80-%D1%85%D0%B0%D0%BD%D0%B0%2C_Xudoyorxon_o%CA%BBrdasi%29.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:Palace_of_Khud%C3%A1y%C3%A1r_Kh%C3%A1n,_Kokand_(%D0%94%D0%B2%D0%BE%D1%80%D0%B5%D1%86_%D0%A5%D1%83%D0%B4%D0%BE%D1%8F%D1%80-%D1%85%D0%B0%D0%BD%D0%B0,_Xudoyorxon_o%CA%BBrdasi).jpg",
      "title": "Palace of Khudáyár Khán, Kokand (Дворец Худояр-хана, Xudoyorxon oʻrdasi).jpg",
      "author": "Petar Milošević",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/3/30/Palace_of_Khud%C3%A1y%C3%A1r_Kh%C3%A1n%2C_Kokand_%28%D0%94%D0%B2%D0%BE%D1%80%D0%B5%D1%86_%D0%A5%D1%83%D0%B4%D0%BE%D1%8F%D1%80-%D1%85%D0%B0%D0%BD%D0%B0%2C_Xudoyorxon_o%CA%BBrdasi%29.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/d/dc/Khudayar_Khan_Palace_night_view.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail_unscaled",
      "source": "https://commons.wikimedia.org/wiki/File:Khudayar_Khan_Palace_night_view.jpg",
      "title": "Khudayar Khan Palace night view.jpg",
      "author": "AdAstraUz",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/8/82/Front_view_of_the_Khudayar_Khan_Palace.jpg/960px-Front_view_of_the_Khudayar_Khan_Palace.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:Front_view_of_the_Khudayar_Khan_Palace.jpg",
      "title": "Front view of the Khudayar Khan Palace.jpg",
      "author": "AdAstraUz",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/8/82/Front_view_of_the_Khudayar_Khan_Palace.jpg"
    }
  ],
  "40": [
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/7/7b/Hall_with_Wooden_Timbers_-_Jami_Mosque_-_Kokand_-_Uzbekistan_-_01_%287536318334%29.jpg/960px-Hall_with_Wooden_Timbers_-_Jami_Mosque_-_Kokand_-_Uzbekistan_-_01_%287536318334%29.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:Hall_with_Wooden_Timbers_-_Jami_Mosque_-_Kokand_-_Uzbekistan_-_01_(7536318334).jpg",
      "title": "Hall with Wooden Timbers - Jami Mosque - Kokand - Uzbekistan - 01 (7536318334).jpg",
      "author": "Adam Jones from Kelowna, BC, Canada",
      "license": "CC BY-SA 2.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/2.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/7/7b/Hall_with_Wooden_Timbers_-_Jami_Mosque_-_Kokand_-_Uzbekistan_-_01_%287536318334%29.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/5/59/Qo%CA%BBqon_jome_masjidi.jpg/960px-Qo%CA%BBqon_jome_masjidi.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:Qo%CA%BBqon_jome_masjidi.jpg",
      "title": "Qoʻqon jome masjidi.jpg",
      "author": "Dmitriy Tashkent",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/5/59/Qo%CA%BBqon_jome_masjidi.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/d/d7/Amin_Beg_Madrassah%2C_Kokand_%28495828%29.jpg/960px-Amin_Beg_Madrassah%2C_Kokand_%28495828%29.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:Amin_Beg_Madrassah,_Kokand_(495828).jpg",
      "title": "Amin Beg Madrassah, Kokand (495828).jpg",
      "author": "upyernoz from Haverford, USA",
      "license": "CC BY 2.0",
      "licenseUrl": "https://creativecommons.org/licenses/by/2.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/d/d7/Amin_Beg_Madrassah%2C_Kokand_%28495828%29.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/1/16/Hall_with_Wooden_Timbers_-_Jami_Mosque_-_Kokand_-_Uzbekistan_-_02_%287536692452%29.jpg/960px-Hall_with_Wooden_Timbers_-_Jami_Mosque_-_Kokand_-_Uzbekistan_-_02_%287536692452%29.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:Hall_with_Wooden_Timbers_-_Jami_Mosque_-_Kokand_-_Uzbekistan_-_02_(7536692452).jpg",
      "title": "Hall with Wooden Timbers - Jami Mosque - Kokand - Uzbekistan - 02 (7536692452).jpg",
      "author": "Adam Jones from Kelowna, BC, Canada",
      "license": "CC BY-SA 2.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/2.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/1/16/Hall_with_Wooden_Timbers_-_Jami_Mosque_-_Kokand_-_Uzbekistan_-_02_%287536692452%29.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/e/ed/Hall_with_Wooden_Timbers_-_Jami_Mosque_-_Kokand_-_Uzbekistan_-_03_%287536723030%29.jpg/960px-Hall_with_Wooden_Timbers_-_Jami_Mosque_-_Kokand_-_Uzbekistan_-_03_%287536723030%29.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:Hall_with_Wooden_Timbers_-_Jami_Mosque_-_Kokand_-_Uzbekistan_-_03_(7536723030).jpg",
      "title": "Hall with Wooden Timbers - Jami Mosque - Kokand - Uzbekistan - 03 (7536723030).jpg",
      "author": "Adam Jones from Kelowna, BC, Canada",
      "license": "CC BY-SA 2.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/2.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/e/ed/Hall_with_Wooden_Timbers_-_Jami_Mosque_-_Kokand_-_Uzbekistan_-_03_%287536723030%29.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/4/46/Hall_with_Wooden_Timbers_-_Jami_Mosque_-_Kokand_-_Uzbekistan_-_04_%287536401280%29.jpg/960px-Hall_with_Wooden_Timbers_-_Jami_Mosque_-_Kokand_-_Uzbekistan_-_04_%287536401280%29.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:Hall_with_Wooden_Timbers_-_Jami_Mosque_-_Kokand_-_Uzbekistan_-_04_(7536401280).jpg",
      "title": "Hall with Wooden Timbers - Jami Mosque - Kokand - Uzbekistan - 04 (7536401280).jpg",
      "author": "Adam Jones from Kelowna, BC, Canada",
      "license": "CC BY-SA 2.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/2.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/4/46/Hall_with_Wooden_Timbers_-_Jami_Mosque_-_Kokand_-_Uzbekistan_-_04_%287536401280%29.jpg"
    }
  ],
  "41": [
    {
      "url": "https://ozoutback.com.au/Uzbekistan/kokand/slides/20-20130621024.jpg",
      "source": "https://ozoutback.com.au/Uzbekistan/kokand/slides/20-20130621024.html",
      "title": "Dakhma-i Shokhon Mausoleum",
      "author": "ozoutback.com.au",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://ozoutback.com.au/Uzbekistan/kokand/slides/21-20130621025.jpg",
      "source": "https://ozoutback.com.au/Uzbekistan/kokand/slides/21-20130621025.html",
      "title": "Dakhma-i Shokhon Portal Interior",
      "author": "ozoutback.com.au",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://www.manzaratourism.com/userfiles/sightseeing-places/dakhmai_shakhan_cemetery_02.jpg",
      "source": "https://www.manzaratourism.com/uzbekistan/dakhma-i-shakhan-royal-cemetery",
      "title": "Entrance Portal of Dakhma-i-Shakhan",
      "author": "www.manzaratourism.com",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://www.ferganatourism.uz/d/damai_shakhon_0.jpg",
      "source": "https://www.ferganatourism.uz/kokand-2/album/kokand-khazira-dakhmanshakhon",
      "title": "Dahmai Shohon Mausoleum Complex",
      "author": "www.ferganatourism.uz",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://www.advantour.com/img/uzbekistan/kokand/damoi-shakhon3.jpg",
      "source": "https://www.meros.uz/en/object/dahmai-shohon",
      "title": "Damoi Shakhon Tomb Slabs",
      "author": "www.meros.uz",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/c/c2/%D0%9A%D0%BE%D0%BA%D0%B0%D0%BD%D0%B4%2C_%D0%BC%D0%B0%D0%B2%D0%B7%D0%BE%D0%BB%D0%B5%D0%B9_%D0%94%D0%B0%D1%85%D0%BC%D0%B0%D0%B8_%D0%A8%D0%B0%D1%85%D0%BE%D0%BD%D0%B0.jpg",
      "source": "https://commons.wikimedia.org/wiki/File%3A%D0%9A%D0%BE%D0%BA%D0%B0%D0%BD%D0%B4%2C_%D0%BC%D0%B0%D0%B2%D0%B7%D0%BE%D0%BB%D0%B5%D0%B9_%D0%94%D0%B0%D1%85%D0%BC%D0%B0%D0%B8_%D0%A8%D0%B0%D1%85%D0%BE%D0%BD%D0%B0.jpg",
      "title": "Dahma-i-Shakhon Mausoleum Entrance",
      "author": "commons.wikimedia.org",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    }
  ],
  "6": [
    {
      "url": "https://ortaasyaturizm.com/Ozbekistan/Siteler/Ensamble_Hazreti_imam/IMGS/hz1.jpg",
      "source": "https://ortaasyaturizm.com/Ozbekistan/Siteler/Ensamble_Hazreti_imam/En/",
      "title": "Hazrati Imam Complex, Tashkent",
      "author": "ortaasyaturizm.com",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://cdn.guidego.ru/images/625582fe2a47ee93fd0a837e.640x480.jpeg",
      "source": "https://guidego.ru/tashkent/kompleks_hazrati_imam/",
      "title": "Hazrati Imam Complex Courtyard",
      "author": "guidego.ru",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://cdn.4travel.jp/img/thumbnails/imk/travelogue_pict/79/69/94/650x_79699448.jpg?updated_at=1701070700",
      "source": "https://4travel.jp/travelogue/11867631",
      "title": "Hazrati Imam Square in Tashkent",
      "author": "4travel.jp",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://i.imgur.com/tHXV2J5h.jpg",
      "source": "https://arukhlin.livejournal.com/93482.html",
      "title": "Hazrati Imam Ensemble Courtyard",
      "author": "arukhlin.livejournal.com",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/8/8d/Hazrati_Imam_Mosque_01.jpg",
      "source": "https://en.wikipedia.org/wiki/Hazrati_Imam_Complex",
      "title": "Hazrati Imam Mosque Entrance",
      "author": "en.wikipedia.org",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://s3.travelanswer.ru/uploads/places/uzbekistan/tashkent/chijoehp6h-lrjgrskkuxi2sxmy/6.jpg",
      "source": "https://travelanswer.ru/places/mechety-hazrati-imam.html",
      "title": "Hazrati Imam Mosque Courtyard",
      "author": "travelanswer.ru",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    }
  ],
  "49": [
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/HSA_1514.jpg/960px-HSA_1514.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:HSA_1514.jpg",
      "title": "HSA 1514.jpg",
      "author": "Murodbek Yusupov",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/a/ab/HSA_1514.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/0/06/Ko%27kaldosh_madrasasi_02.jpg/960px-Ko%27kaldosh_madrasasi_02.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:Ko%27kaldosh_madrasasi_02.jpg",
      "title": "Ko'kaldosh madrasasi 02.jpg",
      "author": "Humoyun Mehridinov",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/0/06/Ko%27kaldosh_madrasasi_02.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/8/8a/Ko%27kaldosh_madrasasi_04.jpg/960px-Ko%27kaldosh_madrasasi_04.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:Ko%27kaldosh_madrasasi_04.jpg",
      "title": "Ko'kaldosh madrasasi 04.jpg",
      "author": "Humoyun Mehridinov",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/8/8a/Ko%27kaldosh_madrasasi_04.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/1/1e/HSA_1511.jpg/960px-HSA_1511.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:HSA_1511.jpg",
      "title": "HSA 1511.jpg",
      "author": "Murodbek Yusupov",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/1/1e/HSA_1511.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/0/06/Ko%27kaldosh_madrasasi_01.jpg/960px-Ko%27kaldosh_madrasasi_01.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:Ko%27kaldosh_madrasasi_01.jpg",
      "title": "Ko'kaldosh madrasasi 01.jpg",
      "author": "Humoyun Mehridinov",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/0/06/Ko%27kaldosh_madrasasi_01.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/0/06/Ko%27kaldosh_madrasasi_03.jpg/960px-Ko%27kaldosh_madrasasi_03.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:Ko%27kaldosh_madrasasi_03.jpg",
      "title": "Ko'kaldosh madrasasi 03.jpg",
      "author": "Humoyun Mehridinov",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/0/06/Ko%27kaldosh_madrasasi_03.jpg"
    }
  ],
  "38": [
    {
      "url": "https://bookatour.me/uploads/content/MsmaKX4La41MGAqDfsdlqpfU1mH2PcT22qPj4x2g.jpeg",
      "source": "https://bookatour.me/uzbekistan/attraction/shayhantaur-complex-tashkent.html",
      "title": "Shayhantaur Mausoleum in Tashkent",
      "author": "bookatour.me",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://uzbekistan.travel/storage/app/media/uploaded-files/0c481257bcd46b7b1dde75ac8995d8fc.jpg",
      "source": "https://uzbekistan.travel/en/o/sheikhantaur-ensemble/",
      "title": "Sheikhantaur Mausoleum Interior",
      "author": "uzbekistan.travel",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://uzbekistan.travel/storage/app/media/nargiza/cropped-images/IMG_0505-0-0-0-0-1594189532.jpg",
      "source": "https://uzbekistan.travel/en/o/sheikhantaur-ensemble/",
      "title": "Sheikhantaur Mausoleum Complex",
      "author": "uzbekistan.travel",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://mytashkent.uz/wp-content/uploads/2019/11/2-2.jpg",
      "source": "https://mytashkent.uz/2019/11/25/starye-fotografii-iz-telegram-kanala-tashkent-retrospective/",
      "title": "Sheikhantaur Mausoleum Complex in Early 1900s",
      "author": "mytashkent.uz",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://img.pac.ru/landmarks/520285/big/8B90540AC0A880146723BF07030EE179.jpg",
      "source": "https://www.pac.ru/guide/uzbekistan/tashkent/landmarks/memorial-complex-of-sheikhantaur/",
      "title": "Sheikhantaur Memorial Complex",
      "author": "www.pac.ru",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://geocaching.su/photos/areas/121480.jpg",
      "source": "https://geocaching.su/cache/29078/",
      "title": "Sheykhantaur Mausoleum Interior",
      "author": "geocaching.su",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://www.orexca.com/img/uzbekistan/tashkent/tashkent-shayhantaur-memorial3.jpg",
      "source": "https://www.orexca.com/uzbekistan/tashkent/complex_shayhantahur.htm",
      "title": "Shayhantaur Memorial Complex Interior",
      "author": "www.orexca.com",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://www.orientalarchitecture.com/gallery/uzbekistan/tashkent/kaldyrgach-bey-mausoleum/misc/kaldyrgach-bey_BIG.jpg",
      "source": "https://www.orientalarchitecture.com/sid/1297/uzbekistan/tashkent/kaldyrgach-bey-mausoleum",
      "title": "Kaldyrgach Bey Mausoleum in Tashkent",
      "author": "www.orientalarchitecture.com",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    }
  ],
  "13": [
    {
      "url": "https://mytashkent.uz/wp-content/uploads/2015/03/old_35.jpg",
      "source": "https://mytashkent.uz/2015/03/23/zangiota-starye-fotografii/",
      "title": "Zangiota Mausoleum in Vintage Photograph",
      "author": "mytashkent.uz",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://www.shoshziyorat.uz/images/regions/4/12/1.jpg",
      "source": "https://www.shoshziyorat.uz/de/subdetails.php?objectid=12&regionid=4",
      "title": "Zangiota Mausoleum Complex",
      "author": "www.shoshziyorat.uz",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://www.advantour.com/img/uzbekistan/tashkent/zangiata.jpg",
      "source": "https://www.advantour.com/uzbekistan/tashkent/zangiata.htm",
      "title": "Zangiata Mausoleum Courtyard",
      "author": "www.advantour.com",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://dolorestravel.com/uploads/ModelContentRow/1030/service_content-65e4c82dbb902.jpg",
      "source": "https://dolorestravel.com/ru/guide/zangiata",
      "title": "Mausoleum of Zangiata",
      "author": "dolorestravel.com",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://www.turkestantravel.com/wp-content/uploads/2021/03/Zangiota.jpg",
      "source": "https://www.turkestantravel.com/en/sights/zangiota-complex-in-tashkent/",
      "title": "Zangiota Complex Courtyard",
      "author": "www.turkestantravel.com",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://airial.travel/_next/image?q=70&url=https%3A%2F%2Fupload.wikimedia.org%2Fwikipedia%2Fcommons%2F7%2F73%2FUnknown_mausoleum_%25E2%2584%25962%252C_Shah-i-Zinda.jpg&w=3840",
      "source": "https://airial.travel/attractions/uzbekistan/tashkent/zangiata-mausoleum-complex-YGzntuhh",
      "title": "Zangiata Mausoleum Complex Entrance",
      "author": "airial.travel",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    }
  ],
  "51": [
    {
      "url": "https://caravan-info.uz/netcat_files/generated/17/27/1000x500/5493/cf10b2b8ca679d5ef79776490c2a18f3.jpg?crop=0%3A0%3A0%3A0&hash=240a529b6b2cb45213eeb061393802ed&resize_mode=1&v=20250604070542&wm_m=0",
      "source": "https://caravan-info.uz/ru/culture/967064-unikalnye-nahodki-epohi-timuridov-sdelany-uzbexko-turetskoy-expeditsiey-pod-tashkentom.html",
      "title": "Timurid-Era Discoveries at Shahruhiya",
      "author": "caravan-info.uz",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://storage.buzb.uz/image/2025/6/4/f5990e1f-fcfc-4a15-8c5e-5280978a0af5upload-n3-pic4_zoom-1500x1500-22675.jpg",
      "source": "https://buzb.uz/en/news/archaeologists-found-artifacts-from-the-timurid-era-near-tashkent",
      "title": "Timurid-Era Artifacts Unearthed Near Tashkent",
      "author": "buzb.uz",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://storage.academy.uz/source/1/news/1/Yh-TTGTe_xY1Ml2COWxa5EMJCZOgtRCv.jpg",
      "source": "https://www.academy.uz/uz/news/shohruxiya-yodgorligi",
      "title": "Shohruxiya Archaeological Excavation",
      "author": "www.academy.uz",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://storage.academy.uz/source/1/news/1/photo_2025-06-15_19-16-02%20%283%29.jpg",
      "source": "https://www.academy.uz/uz/news/shohruxiya-yodgorligi",
      "title": "O'zbekiston Respublikasi Fanlar akademiyasi",
      "author": "www.academy.uz",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://www.arkeolojisanat.com/upload/data/images/blog/3_93.jpeg",
      "source": "https://www.arkeolojisanat.com/shop/blog/ozbekistandaki-sahruhiye-kazilarinda-saray-kalintilari-bulundu_3_1434217.html",
      "title": "Shahruhiye Excavation Finds",
      "author": "www.arkeolojisanat.com",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://www.uzdaily.uz/media/filer_public/01/ab/01ab0f01-4c98-41c8-97c5-cfb88e92e861/rtemuriy-0625.jpg",
      "source": "https://www.uzdaily.uz/en/fortifications-and-artifacts-from-the-era-of-amir-timur-discovered-in-shakhrukhiyah/",
      "title": "Shakhrukhiyah Excavation Uncovers Timurid Fortifications and Remains",
      "author": "www.uzdaily.uz",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    }
  ],
  "7": [
    {
      "url": "https://www.orexca.com/img/uzbekistan/termez/sultan_saodat.jpg",
      "source": "https://www.orexca.com/uzbekistan/termez/sultan_saodat.htm",
      "title": "Sultan Saodat Mausoleum Complex",
      "author": "www.orexca.com",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://uzbekistan.travel/storage/app/media/nargiza/cropped-images/cropped-images/DJI_0027-0-0-0-0-1583387658-0-0-0-0-1583387697.jpg",
      "source": "https://uzbekistan.travel/en/o/sultan-saodat/",
      "title": "Sultan-Saodat Mausoleum Ensemble",
      "author": "uzbekistan.travel",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://images.unsplash.com/photo-1742973266627-2a41a18d9f80?fm=jpg&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D&ixlib=rb-4.1.0&q=60&w=3000",
      "source": "https://unsplash.com/photos/ancient-architecture-with-blue-arched-entrance-S2RyISZA3SM",
      "title": "Sulton Saodat Complex in Termez",
      "author": "unsplash.com",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://dynamic-media-cdn.tripadvisor.com/media/photo-o/19/e3/2e/7f/liiwan-fra-i-due-principali.jpg?h=1100&s=1&w=1100",
      "source": "https://www.tripadvisor.ru/Attraction_Review-g789366-d4932265-Reviews-Sultan_Saodat_Complex-Termiz_Surxondaryo_Province.html",
      "title": "Sultan Saodat Complex Entrance",
      "author": "www.tripadvisor.ru",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://dynamic-media-cdn.tripadvisor.com/media/photo-o/18/17/36/b4/photo2jpg.jpg?h=1100&s=1&w=1100",
      "source": "https://www.tripadvisor.ru/Attraction_Review-g789366-d4932265-Reviews-Sultan_Saodat_Complex-Termiz_Surxondaryo_Province.html",
      "title": "Sultan Saodat Complex in Termez",
      "author": "www.tripadvisor.ru",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://lotustour.uz/eng/files/cities/citiesImages/11Termiz_Yodgorliklar_Sultan_Saodat_Maqbarasi.jpg",
      "source": "https://lotustour.uz/eng/city/6",
      "title": "Sultan Saodat Mausoleum Archway",
      "author": "lotustour.uz",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    }
  ],
  "35": [
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/4/46/Fayaz_Tepe_columns.jpg/960px-Fayaz_Tepe_columns.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:Fayaz_Tepe_columns.jpg",
      "title": "Fayaz Tepe columns.jpg",
      "author": "BrandNavigator",
      "license": "CC BY-SA 3.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/3.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/4/46/Fayaz_Tepe_columns.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/6/62/Fayaz_Tepe_stupa.jpg/960px-Fayaz_Tepe_stupa.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:Fayaz_Tepe_stupa.jpg",
      "title": "Fayaz Tepe stupa.jpg",
      "author": "BrandNavigator",
      "license": "CC BY-SA 3.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/3.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/6/62/Fayaz_Tepe_stupa.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/1/1c/Fayaz_Tepe%2C_Buddhist_archeological_site_near_Termez_in_Uzbekistan%2C1st_to_5th_cents._CER_%281%29.jpg/960px-Fayaz_Tepe%2C_Buddhist_archeological_site_near_Termez_in_Uzbekistan%2C1st_to_5th_cents._CER_%281%29.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:Fayaz_Tepe,_Buddhist_archeological_site_near_Termez_in_Uzbekistan,1st_to_5th_cents._CER_(1).jpg",
      "title": "Fayaz Tepe, Buddhist archeological site near Termez in Uzbekistan,1st to 5th cents. CER (1).jpg",
      "author": "Richard Mortel",
      "license": "CC BY 2.0",
      "licenseUrl": "https://creativecommons.org/licenses/by/2.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/1/1c/Fayaz_Tepe%2C_Buddhist_archeological_site_near_Termez_in_Uzbekistan%2C1st_to_5th_cents._CER_%281%29.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/9/96/Fayaz_Tepe%2C_Buddhist_archeological_site_near_Termez_in_Uzbekistan%2C1st_to_5th_cents._CER_%2810%29.jpg/960px-Fayaz_Tepe%2C_Buddhist_archeological_site_near_Termez_in_Uzbekistan%2C1st_to_5th_cents._CER_%2810%29.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:Fayaz_Tepe,_Buddhist_archeological_site_near_Termez_in_Uzbekistan,1st_to_5th_cents._CER_(10).jpg",
      "title": "Fayaz Tepe, Buddhist archeological site near Termez in Uzbekistan,1st to 5th cents. CER (10).jpg",
      "author": "Richard Mortel",
      "license": "CC BY 2.0",
      "licenseUrl": "https://creativecommons.org/licenses/by/2.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/9/96/Fayaz_Tepe%2C_Buddhist_archeological_site_near_Termez_in_Uzbekistan%2C1st_to_5th_cents._CER_%2810%29.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/2/2f/Fayaz_Tepe%2C_Buddhist_archeological_site_near_Termez_in_Uzbekistan%2C1st_to_5th_cents._CER_%2811%29.jpg/960px-Fayaz_Tepe%2C_Buddhist_archeological_site_near_Termez_in_Uzbekistan%2C1st_to_5th_cents._CER_%2811%29.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:Fayaz_Tepe,_Buddhist_archeological_site_near_Termez_in_Uzbekistan,1st_to_5th_cents._CER_(11).jpg",
      "title": "Fayaz Tepe, Buddhist archeological site near Termez in Uzbekistan,1st to 5th cents. CER (11).jpg",
      "author": "Richard Mortel",
      "license": "CC BY 2.0",
      "licenseUrl": "https://creativecommons.org/licenses/by/2.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/2/2f/Fayaz_Tepe%2C_Buddhist_archeological_site_near_Termez_in_Uzbekistan%2C1st_to_5th_cents._CER_%2811%29.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/d/d2/Fayaz_Tepe%2C_Buddhist_archeological_site_near_Termez_in_Uzbekistan%2C1st_to_5th_cents._CER_%2812%29.jpg/960px-Fayaz_Tepe%2C_Buddhist_archeological_site_near_Termez_in_Uzbekistan%2C1st_to_5th_cents._CER_%2812%29.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:Fayaz_Tepe,_Buddhist_archeological_site_near_Termez_in_Uzbekistan,1st_to_5th_cents._CER_(12).jpg",
      "title": "Fayaz Tepe, Buddhist archeological site near Termez in Uzbekistan,1st to 5th cents. CER (12).jpg",
      "author": "Richard Mortel",
      "license": "CC BY 2.0",
      "licenseUrl": "https://creativecommons.org/licenses/by/2.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/d/d2/Fayaz_Tepe%2C_Buddhist_archeological_site_near_Termez_in_Uzbekistan%2C1st_to_5th_cents._CER_%2812%29.jpg"
    }
  ],
  "36": [
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/0/0c/Kirk-Kiz_fortress_-_Exterior.jpg/960px-Kirk-Kiz_fortress_-_Exterior.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:Kirk-Kiz_fortress_-_Exterior.jpg",
      "title": "Kirk-Kiz fortress - Exterior.jpg",
      "author": "TwoWings",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/0/0c/Kirk-Kiz_fortress_-_Exterior.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/2/22/Kirk-Kiz_fortress_-_Interior-1.jpg/960px-Kirk-Kiz_fortress_-_Interior-1.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:Kirk-Kiz_fortress_-_Interior-1.jpg",
      "title": "Kirk-Kiz fortress - Interior-1.jpg",
      "author": "TwoWings",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/2/22/Kirk-Kiz_fortress_-_Interior-1.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/9/92/Kirk-Kiz_fortress_-_Interior-2.jpg/960px-Kirk-Kiz_fortress_-_Interior-2.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:Kirk-Kiz_fortress_-_Interior-2.jpg",
      "title": "Kirk-Kiz fortress - Interior-2.jpg",
      "author": "TwoWings",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/9/92/Kirk-Kiz_fortress_-_Interior-2.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/2/26/Kirk-Kiz_fortress_-_Interior-3.jpg/960px-Kirk-Kiz_fortress_-_Interior-3.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:Kirk-Kiz_fortress_-_Interior-3.jpg",
      "title": "Kirk-Kiz fortress - Interior-3.jpg",
      "author": "TwoWings",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/2/26/Kirk-Kiz_fortress_-_Interior-3.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/2/22/Kirk-Kiz_fortress_-_Interior-4.jpg/960px-Kirk-Kiz_fortress_-_Interior-4.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:Kirk-Kiz_fortress_-_Interior-4.jpg",
      "title": "Kirk-Kiz fortress - Interior-4.jpg",
      "author": "TwoWings",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/2/22/Kirk-Kiz_fortress_-_Interior-4.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/2/27/Kirk-Kiz_fortress_-_Interior-5.jpg/960px-Kirk-Kiz_fortress_-_Interior-5.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:Kirk-Kiz_fortress_-_Interior-5.jpg",
      "title": "Kirk-Kiz fortress - Interior-5.jpg",
      "author": "TwoWings",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/2/27/Kirk-Kiz_fortress_-_Interior-5.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/4/4a/Kirk-Kiz_fortress_-_Interior-6.jpg/960px-Kirk-Kiz_fortress_-_Interior-6.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:Kirk-Kiz_fortress_-_Interior-6.jpg",
      "title": "Kirk-Kiz fortress - Interior-6.jpg",
      "author": "TwoWings",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/4/4a/Kirk-Kiz_fortress_-_Interior-6.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/0/04/Kirk-Kiz_fortress_-_Interior-7.jpg/960px-Kirk-Kiz_fortress_-_Interior-7.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:Kirk-Kiz_fortress_-_Interior-7.jpg",
      "title": "Kirk-Kiz fortress - Interior-7.jpg",
      "author": "TwoWings",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/0/04/Kirk-Kiz_fortress_-_Interior-7.jpg"
    }
  ],
  "8": [
    {
      "url": "https://ovozitojik.uz/yii2images/images/image-by-item-and-alias?dirtyAlias=bff2adb028-1_x770%402x.jpg&item=News14418",
      "source": "https://ovozitojik.uz/news/14418",
      "title": "Raboti Malik Caravanserai Entrance",
      "author": "ovozitojik.uz",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://static.wixstatic.com/media/86e751_6e5429606f5b4ef1a88dc196602983c3~mv2.jpg/v1/fit/w_695%2Ch_464%2Cq_90%2Cenc_avif%2Cquality_auto/86e751_6e5429606f5b4ef1a88dc196602983c3~mv2.jpg",
      "source": "https://www.intofarlands.com/silkroad/karakum-corridor",
      "title": "Rabati Malik Caravanserai Ruins",
      "author": "www.intofarlands.com",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://static.wixstatic.com/media/86e751_7eacfec9695d446d876edb58b1160be3~mv2.jpg/v1/fill/w_1920%2Ch_1281%2Cal_c%2Cq_90/IMG_5341.JPG",
      "source": "https://www.intofarlands.com/silkroad/karakum-corridor",
      "title": "Rabati Malik Caravanserai Portal",
      "author": "www.intofarlands.com",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://dome.mit.edu/bitstream/handle/1721.3/52793/144767_sv.jpg?isAllowed=y&sequence=2",
      "source": "https://dome.mit.edu/handle/1721.3/52793",
      "title": "Ribat‑i Malik Caravanserai Entrance Ruins",
      "author": "dome.mit.edu",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://api.society.uz/media/news/Brown_Scrapbook_Creative_Project_Presentation_4YyiX3R.png",
      "source": "https://society.uz/news/detail/news/2430",
      "title": "Raboti Malik Sardoba Cistern",
      "author": "society.uz",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://about-planet.ru/images/asia/arxitektura/karavan_saray/karavan-saray-rabat-malik.jpg",
      "source": "https://about-planet.ru/arhitektura-azii/karavan-saraj-rabat-malik",
      "title": "Rabat-Malik Caravanserai Ruins",
      "author": "about-planet.ru",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    }
  ],
  "31": [
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/7/7f/Petroglyphs_of_animals.jpg",
      "source": "https://en.wikipedia.org/wiki/Sarmishsay",
      "title": "Sarmishsay Animal Petroglyphs",
      "author": "en.wikipedia.org",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://storage.humodoc.com/humo-prod/images/mag/news-thumbnail/c5c8bc078f1c7dedccaacb78ee237ae3dd9c19d4/large.webp",
      "source": "https://mag.humodoc.com/en/2025/11/21/hd-navigator/hd-guide/5-unusual-places-in-western-uzbekistan",
      "title": "Sarmishsoy Petroglyphs in the Nurata Mountains",
      "author": "mag.humodoc.com",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://www.travelosophers.com/wp-content/uploads/2023/03/SARMISHSAY-.jpg",
      "source": "https://www.travelosophers.com/destinations/asia/uzbekistan/",
      "title": "Petroglyphs of Sarmishsay Gorge",
      "author": "www.travelosophers.com",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://uzreport.news/fotobank/image/89af104f4f663fb4fb9e4577863cf2c3.jpeg",
      "source": "https://uzreport.news/culture/sarmishsoy-ochiq-osmon-ostidagi-sirli-muzey-suratlarda",
      "title": "Sarmishsoy Open-Air Rock Art",
      "author": "uzreport.news",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/3/37/Petroglyph_of_an_animal.jpg",
      "source": "https://en.wikipedia.org/wiki/Sarmishsay",
      "title": "Horned Animal Petroglyph",
      "author": "en.wikipedia.org",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/f/f3/2023.03.20_Sarmishsay_012.jpg",
      "source": "https://commons.wikimedia.org/wiki/File%3A2023.03.20_Sarmishsay_012.jpg",
      "title": "Ancient Petroglyphs in Sarmishsay Canyon",
      "author": "commons.wikimedia.org",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://anhor.uz/wp-content/uploads/2020/11/3231.jpg",
      "source": "https://anhor.uz/culture/petroglifi-sarmishsaya-muzey-pod-otkritim-nebom/",
      "title": "Petroglyphs of Sarmishsay Gorge",
      "author": "anhor.uz",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    }
  ],
  "32": [
    {
      "url": "https://uzbekistan.travel/storage/app/media/nargiza/cropped-images/chasma-0-0-0-0-1583233888.jpg",
      "source": "https://uzbekistan.travel/en/o/chashma-complex/",
      "title": "Chashma Complex in Nurata",
      "author": "uzbekistan.travel",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://www.advantour.com/img/uzbekistan/nurata/nurata-banner.jpg",
      "source": "https://www.advantour.com/uzbekistan/nurata/chashma-complex.htm",
      "title": "The Chashma Complex in Nurata",
      "author": "www.advantour.com",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://dynamic-media-cdn.tripadvisor.com/media/photo-o/17/09/ea/5e/mosque-madrassah.jpg?h=-1&s=1&w=1200",
      "source": "https://www.tripadvisor.com.au/Attraction_Review-g12879833-d17168629-Reviews-Chashma-Nurota_Navoiy_Province.html",
      "title": "Chashma Mosque Complex in Nurota",
      "author": "www.tripadvisor.com.au",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://www.travel-bliss.uz/uploads/tour/nurata-chashma-sacred-spring.jpg",
      "source": "https://www.travel-bliss.uz/it/tour/nuaratu-homestay-4-days-tour",
      "title": "Sacred Chashma Mosque in Nurata",
      "author": "www.travel-bliss.uz",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://www.advantour.com/img/uzbekistan/images/nurata.jpg",
      "source": "https://www.advantour.com/uzbekistan/nurata.htm",
      "title": "Chashma Holy Spring Complex in Nurata",
      "author": "www.advantour.com",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://www.advantour.com/img/uzbekistan/nurata/nurata-tours.jpg",
      "source": "https://www.advantour.com/es/uzbekistan/nurata/viajes.htm",
      "title": "Nurata Holy Spring Complex",
      "author": "www.advantour.com",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://blog-imgs-172.fc2.com/f/u/r/furafuramachiaruki/nurata-chashma-spring-20240711-1391-28.jpg",
      "source": "https://furafuramachiaruki.blog.fc2.com/blog-entry-1391.html",
      "title": "Chashma Spring and Mausoleum in Nurata",
      "author": "furafuramachiaruki.blog.fc2.com",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://uzbekistan.travel/storage/app/uploads/public/679/76a/352/thumb_4310_600_480_0_0_auto.jpg",
      "source": "https://uzbekistan.travel/en/o/chashma-complex/",
      "title": "Chashma Complex Friday Mosque",
      "author": "uzbekistan.travel",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    }
  ],
  "9": [
    {
      "url": "https://visitsilkroad.org/wp-content/uploads/2021/07/Remains-of-the-settlement-of-Ershi-Mingtepa-featured_image-1024x576.jpg",
      "source": "https://visitsilkroad.org/location/uzbekistan/",
      "title": "Mingtepa Ancient City Marker",
      "author": "visitsilkroad.org",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://cdn1.img.sputniknews.uz/img/16/71/167130_0%3A397%3A2009%3A1527_1920x0_80_0_0_586c1afcd464bf7b273c5b30db3e6f34.jpg",
      "source": "https://oz.sputniknews.uz/20170111/4569256.html",
      "title": "Excavation at Ancient Mingtepa",
      "author": "oz.sputniknews.uz",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://visitsilkroad.org/wp-content/uploads/2021/05/Mingtepa-Archaeological-site-Andijan-2.jpg",
      "source": "https://visitsilkroad.org/destination/uzbekistan/andijan/",
      "title": "Mingtepa Archaeological Site Near Andijan",
      "author": "visitsilkroad.org",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://static.timesofisrael.com/blogs/uploads/2021/10/mingtepa1-0-0-0-0-1582786637.jpg",
      "source": "https://blogs.timesofisrael.com/ancient-and-unique-uzbekistan-andijan-region-i/",
      "title": "Mingtepa Ancient Fortress Ruins",
      "author": "blogs.timesofisrael.com",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://cdn.uza.uz/2026/04/14/14/20/NsSt9pnacgcXudVkUfgtOIfDz4MmlVNw_front.jpg",
      "source": "https://uza.uz/uz/posts/mingtepa-zamonaviy-turizm-markaziga-aylanadi_844438",
      "title": "Mingtepa Tourism Site Inspection",
      "author": "uza.uz",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://www.xinhuanet.com/world/2019-11/01/1125181148_15725905269581n.jpg",
      "source": "https://www.xinhuanet.com/world/2019-11/01/c_1125181148.htm",
      "title": "Tomb Excavation at Mingtepe Ancient City",
      "author": "www.xinhuanet.com",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    }
  ],
  "27": [
    {
      "url": "https://storage.kun.uz/source/6/2WfxezoMo_XGWZFL2vrsPEMZrDjIVK0r.jpg",
      "source": "https://kun.uz/news/2020/05/21/andijonning-sayohatbop-5-maskani-fotojamlanma",
      "title": "Brick Mosque in Andijan",
      "author": "kun.uz",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/1/13/Jome_masjid_majmuasi_2.jpg",
      "source": "https://en.wikipedia.org/wiki/Andijan_Jame_Mosque_Complex",
      "title": "Andijan Jame Mosque Complex Veranda",
      "author": "en.wikipedia.org",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://www.advantour.com/img/uzbekistan/andijan/jami-complex.jpg",
      "source": "https://www.advantour.com/uzbekistan/andijan/djami.htm",
      "title": "Jami Complex, Andijan",
      "author": "www.advantour.com",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://discovery-russia.ru/photos/big/Marina_Idiatulina.jpg",
      "source": "https://discovery-russia.ru/asia/uzbekistan/andizhan-/mechet-dzhami-v-andizhane/",
      "title": "Jami Mosque in Andijan",
      "author": "discovery-russia.ru",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://global-geography.org/attach/Geography/Asia/Uzbekistan/Pictures/Fergana_Valley/Andijan_-_Juma_Madrassah_1/B045_Jummi_Medrese_Andijan_Jummi_Medrese_Andijan.jpg",
      "source": "https://global-geography.org/af/Geography/Asia/Uzbekistan/Pictures/Fergana_Valley/Andijan_-_Juma_Madrassah_1",
      "title": "Juma Madrassah Courtyard in Andijan",
      "author": "global-geography.org",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://www.advantour.com/img/uzbekistan/andijan/jami-complex2.jpg",
      "source": "https://www.advantour.com/uzbekistan/andijan/djami.htm",
      "title": "Jami Complex Minaret in Andijan",
      "author": "www.advantour.com",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://www.ozoutback.com.au/Uzbekistan/andijan/slides/14-20130625007.jpg",
      "source": "https://ozoutback.com.au/Uzbekistan/andijan/slides/14-20130625007.html",
      "title": "Jome Madrasah in Andijan",
      "author": "ozoutback.com.au",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://pastvu.com/_p/d/w/u/q/wuqz3vc9pz90d4q683.jpg",
      "source": "https://pastvu.com/p/375548",
      "title": "Andijan’s Juma Mosque Postcard",
      "author": "pastvu.com",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    }
  ],
  "10": [
    {
      "url": "https://cdn.uza.uz/2025/04/17/17/31/0c09WXJCwzE7xhL6rKGVBNqRgjdbY03B_front.jpg",
      "source": "https://uza.uz/oz/posts/axsikent-tarix-va-kelajak-maskani_710544",
      "title": "Axsikent Excavation Site",
      "author": "uza.uz",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://uzbekistan.travel/storage/app/media/uploaded-files/axsikent2.jpg",
      "source": "https://uzbekistan.travel/en/o/ancient-city-of-akhsikent/",
      "title": "Ancient Akhsikent Ruins",
      "author": "uzbekistan.travel",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://cdn1.img.sputniknews.uz/img/1168/76/11687610_666%3A0%3A2714%3A2048_1920x0_80_0_0_33114214ebae16b1a2bfa0d3452751e6.jpg",
      "source": "https://uz.sputniknews.ru/amp/20190609/Kakoy-byla-drevnyaya-stolitsa-Fergany-11695704.html",
      "title": "Ancient Ahsikent Excavation Site",
      "author": "uz.sputniknews.ru",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://www.uzdaily.uz/media/storage/article-ru/May2022/photo_2022-05-25_10-25-28.jpg",
      "source": "https://www.uzdaily.uz/ru/drevnii-gorod-akhsikent/",
      "title": "Ancient City Ruins of Akhsikent",
      "author": "www.uzdaily.uz",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://www.orexca.com/img/uzbekistan/namangan-akhsykent.jpg",
      "source": "https://www.orexca.com/uzbekistan/namangan/akhsykent.htm",
      "title": "Ancient Settlement Mound in Namangan",
      "author": "www.orexca.com",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://cdn1.img.sputniknews.uz/img/07e7/0b/06/40714683_0%3A0%3A1280%3A853_1920x0_80_0_0_c72dbae21709f76d7908c4134f8c981a.jpg",
      "source": "https://uz.sputniknews.ru/20231106/uzbekistan-axsikent-zaversheny-raskopki-40715983.html",
      "title": "Ahsikent Open-Air Museum Excavations",
      "author": "uz.sputniknews.ru",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://uzbekistan.travel/storage/app/media/uploaded-files/axsikent.jpg",
      "source": "https://uzbekistan.travel/en/o/ancient-city-of-akhsikent/",
      "title": "Axsikent Entrance Sign",
      "author": "uzbekistan.travel",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://xs.uz/upload/post/2024/10/11/c7b9f43eccf6c2bfb820ea841f0999c61011.jpg",
      "source": "https://xs.uz/uz/post/tarikh-va-taraqqiyot-tutashgan-nuqta",
      "title": "Axsikent Archaeological Excavation",
      "author": "xs.uz",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    }
  ],
  "28": [
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/1/12/The_mausoleum_of_Khoja_Amin.jpg/960px-The_mausoleum_of_Khoja_Amin.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:The_mausoleum_of_Khoja_Amin.jpg",
      "title": "The mausoleum of Khoja Amin.jpg",
      "author": "Komilkhuja",
      "license": "CC BY 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/1/12/The_mausoleum_of_Khoja_Amin.jpg"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/7/75/The_text_written_above_the_entrance_to_the_mausoleum_of_Khoja_Amin.png/960px-The_text_written_above_the_entrance_to_the_mausoleum_of_Khoja_Amin.png",
      "source": "https://commons.wikimedia.org/wiki/File:The_text_written_above_the_entrance_to_the_mausoleum_of_Khoja_Amin.png",
      "title": "The text written above the entrance to the mausoleum of Khoja Amin.png",
      "author": "Komilkhuja",
      "license": "CC BY 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by/4.0",
      "original": "https://upload.wikimedia.org/wikipedia/commons/7/75/The_text_written_above_the_entrance_to_the_mausoleum_of_Khoja_Amin.png"
    },
    {
      "url": "https://nampravda.uz/images/IMG_1622.JPG",
      "source": "https://nampravda.uz/kultura/arhitekturnoe_chudo_vremen_barokko.html",
      "title": "Mausoleum of Haji Amin",
      "author": "nampravda.uz",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://cdn.uza.uz/2020/10/02/10/38/U7HjXOfDcjxIBevYsRkzeEAZlWfQoPSY_normal.jpg",
      "source": "https://uza.uz/oz/posts/fotoreportaj-namangandagi-qadimiy-xo-ja-amin-maqbarasi-23-06-2020",
      "title": "Khoja Amin Mausoleum Dome Interior",
      "author": "uza.uz",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://photocdn.photogoroda.com/source2/cn9787/r9836/c9838/106979013.jpg?v=20171213112136",
      "source": "https://photogoroda.com/foto-448283-hzha-amin-pishtaq-iwan-am-mausoleum.html",
      "title": "Khoja Amin Mausoleum Entrance",
      "author": "photogoroda.com",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://uza.uz/upload/medialibrary/e83/photo_2020_06_23_12_09_26.jpg",
      "source": "https://uza.uz/oz/posts/fotoreportaj-namangandagi-qadimiy-xo-ja-amin-maqbarasi-23-06-2020",
      "title": "Khoja Amin Mausoleum Interior",
      "author": "uza.uz",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    }
  ],
  "29": [
    {
      "url": "https://telegra.ph/file/0af7fa3924da3264d6c79.jpg",
      "source": "https://telegra.ph/MULLO-QIRGIZ-MADRASASI-01-19",
      "title": "Mulla Qirg‘iz Madrasasi in Namangan",
      "author": "telegra.ph",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://www.silkroadchallenge.com/cms_upload/pics/central_asia_loop/centralasia39t.jpg?v=2",
      "source": "https://www.silkroadchallenge.com/the-central-asia-loop",
      "title": "Namangan Market by a Historic Madrasa",
      "author": "www.silkroadchallenge.com",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://blog.nixtour.com/wp-content/uploads/2024/12/mulla-kirgiz.jpg",
      "source": "https://blog.nixtour.com/top-5-tourist-destinations-to-visit-in-namangan/",
      "title": "Mulla Kyrgz Madrassah and Courtyard Market",
      "author": "blog.nixtour.com",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://uzbekistan1.com/wp-content/uploads/mulla-kirgiz-3.jpg",
      "source": "https://uzbekistan1.com/mullo-kirgiz-madrasah/",
      "title": "Mullo Kirgiz Madrasah in Namangan",
      "author": "uzbekistan1.com",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://www.nampravda.uz/images/photo_2024-07-26_17-48-25.jpg",
      "source": "https://www.nampravda.uz/kultura/medrese_mulla_kirgiz_stanet_centrom_remesel_i_turizma.html",
      "title": "Mulla Kirgiz Madrasa in Namangan",
      "author": "www.nampravda.uz",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://www.sayohatqil.uz/_next/image?q=75&url=%2FDestinations%2FNamangan.jpg&w=3840",
      "source": "https://www.sayohatqil.uz/namangan",
      "title": "Namangan’s Historic Brick Edifice",
      "author": "www.sayohatqil.uz",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://anhor.uz/wp-content/uploads/2020/11/7994.jpg",
      "source": "https://anhor.uz/news/medrese-mulla-kirgiz-pereedet-stanet-hidoya/",
      "title": "Mulla-Kirgiz Madrasa Relocation",
      "author": "anhor.uz",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    }
  ],
  "11": [
    {
      "url": "https://photocdn.photogoroda.com/source2/cn9787/r9806/c9807/93738271.jpg?v=20171213112136",
      "source": "https://photogoroda.com/foto-446997-sad-ibn-vaqqos.html",
      "title": "Sa`d ibn Vaqqos Mausoleum in Gallyaral",
      "author": "photogoroda.com",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://i0.wp.com/uzbloknot.com/wp-content/uploads/2025/01/5-1.jpg?ssl=1",
      "source": "https://uzbloknot.com/2025/01/12/gallyaaral-is-one-of-the-most-ancient-villages-in-uzbekistan/",
      "title": "Red-Brick Staircase to a Foggy Mausoleum",
      "author": "uzbloknot.com",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://uzbekistan.travel/storage/app/media/Turistik%20marshrutlar/Baxmal/cropped-images/image-5-0-0-0-0-1706846832.jpg",
      "source": "https://uzbekistan.travel/ru/o/zhivopisnaya-priroda-i-svyatyni-bahmalya/",
      "title": "Shrine of Saad ibn Abu Wakkas",
      "author": "uzbekistan.travel",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://www.uztrips.com/uploads/sights/0278f918b9c69798e2715f1df7dd6a05.jpg",
      "source": "https://www.uztrips.com/en/sights/-sayd-ibn-abu-vakkos",
      "title": "Sayd Ibn Abu Vakkos Memorial Complex",
      "author": "www.uztrips.com",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://www.meros.uz/upload/2017/02/a33fb9802cc40d9979fdfee5be8cd843-large.jpg",
      "source": "https://meros.uz/en/object/sad-ibn-abu-vaqqos-ziyoratgohi",
      "title": "Sa‘d Ibn Abu Vaqqos Shrine by the Lake",
      "author": "meros.uz",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://www.uztrips.com/uploads/sights/afb5bec73f756badbf52812d0e95db5b.jpg",
      "source": "https://www.uztrips.com/en/sights/-sayd-ibn-abu-vakkos",
      "title": "Sayd Ibn Abu Vakkos Memorial Courtyard",
      "author": "www.uztrips.com",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://www.meros.uz/uploads/wonder/wonder/9db1f84d0e5b89efb0fba4ec9255b35b.jpg",
      "source": "https://meros.uz/object/sad-ibn-abu-vaqqos-ziyoratgohi",
      "title": "Sa‘d Ibn Abu Vaqqos Shrine Gathering",
      "author": "meros.uz",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    }
  ],
  "50": [
    {
      "url": "https://zomintour.uz/storage/uploads/XMg9uYSmpL4qPlAliaEG519GfCPpvKHMHnoYzElK.jpg",
      "source": "https://zomintour.uz/en/attractions/view/xoja-kondalang-parpi-ota-ziyoratgohi",
      "title": "Xoja Ko‘ndalang (Parpi ota) — Zomin, 1",
      "author": "ZominTour",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://zomintour.uz/storage/attractions/3/6GV667w3MpsArYnM6BtnAuXp1srRske8wIUuVXSG.jpg",
      "source": "https://zomintour.uz/en/attractions/view/xoja-kondalang-parpi-ota-ziyoratgohi",
      "title": "Xoja Ko‘ndalang (Parpi ota) — Zomin, 2",
      "author": "ZominTour",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://zomintour.uz/storage/attractions/3/y6qIbsoyqROhAQn2RUofZ179Rj6JTJiSakagIEf7.jpg",
      "source": "https://zomintour.uz/en/attractions/view/xoja-kondalang-parpi-ota-ziyoratgohi",
      "title": "Xoja Ko‘ndalang (Parpi ota) — Zomin, 3",
      "author": "ZominTour",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://zomintour.uz/storage/attractions/3/a6IBuz9HLkkRWdxhtUVboHc7MxeUe86UqW8bzkoK.jpg",
      "source": "https://zomintour.uz/en/attractions/view/xoja-kondalang-parpi-ota-ziyoratgohi",
      "title": "Xoja Ko‘ndalang (Parpi ota) — Zomin, 4",
      "author": "ZominTour",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://zomintour.uz/storage/attractions/3/I9l4p3tGq0OETnv5OIbhn8rbWNocBi6Wviu7YHXl.jpg",
      "source": "https://zomintour.uz/en/attractions/view/xoja-kondalang-parpi-ota-ziyoratgohi",
      "title": "Xoja Ko‘ndalang (Parpi ota) — Zomin, 5",
      "author": "ZominTour",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://zomintour.uz/storage/attractions/3/MDDBh5Brr9oVKHGcWrh0n2VX9oqfKxF0xCcXB0pd.jpg",
      "source": "https://zomintour.uz/en/attractions/view/xoja-kondalang-parpi-ota-ziyoratgohi",
      "title": "Xoja Ko‘ndalang (Parpi ota) — Zomin, 6",
      "author": "ZominTour",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    }
  ],
  "14": [
    {
      "url": "https://cdn.uza.uz/2026/09/16/17/25/PtpyCQmwyjz2FZcJ1j7ClXEgRBb4RCPz_normal.png",
      "source": "https://uza.uz/ar/posts/yogochli-sardoba-tarix-va-turizm-uygunlashgan-maskan_909804",
      "title": "Yog‘ochli Sardoba in Sirdaryo",
      "author": "uza.uz",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://cdn.uza.uz/2025/09/22/12/32/BZTozMvn3JXaTummQc6UsrfVSmFXHHBN_normal.jpg",
      "source": "https://uza.uz/uz/posts/yogochli-sardoba-yunesko-ekspertlari-etiborida_762839",
      "title": "Yogochli Sardoba Reservoir",
      "author": "uza.uz",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://cdn.uza.uz/2025/05/01/17/02/RjbCqPH0umh5eEJmVhCkT2st8U3jqiLG_front.jpg",
      "source": "https://uza.uz/oz/posts/yogochli-sardoba-sirdaryoning-turizm-salohiyatini-ochuvchi-noyob-yodgorlik_715403",
      "title": "Cultural Gathering at Yog‘ochli Sardoba",
      "author": "uza.uz",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/a/a4/Sardoba_%28og%27ochli%2C_ichki_qismi%291.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:Sardoba_%28og%27ochli%2C_ichki_qismi%291.jpg",
      "title": "Sardoba (og'ochli, ichki qismi)1.jpg",
      "author": "Panpanchik",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0/"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/a/a5/Sardoba_%28og%27ochli%2C_tashqi_qismi%29.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:Sardoba_%28og%27ochli%2C_tashqi_qismi%29.jpg",
      "title": "Sardoba (og'ochli, tashqi qismi).jpg",
      "author": "Panpanchik",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0/"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/4/4e/Sardoba_%28og%27ochli%2C_darchasi%291.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:Sardoba_%28og%27ochli%2C_darchasi%291.jpg",
      "title": "Sardoba (og'ochli, darchasi)1.jpg",
      "author": "Panpanchik",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0/"
    },
    {
      "url": "https://upload.wikimedia.org/wikipedia/commons/0/02/Sardoba_%28og%27ochli%2C_suv_saqlash_hovuzi%291.jpg",
      "source": "https://commons.wikimedia.org/wiki/File:Sardoba_%28og%27ochli%2C_suv_saqlash_hovuzi%291.jpg",
      "title": "Sardoba (og'ochli, suv saqlash hovuzi)1.jpg",
      "author": "Panpanchik",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0/"
    }
  ],
  "15": [
    {
      "url": "https://st.muslim.uz/cache/3/c/b/d/c/3cbdc18541451f9c9c99d7d7ef3204df13992017.jpeg",
      "source": "https://www.muslim.uz/uz/e/post/38907-qadimiy-xovos-tarixi",
      "title": "Qadimiy Xovos xarobalari",
      "author": "www.muslim.uz",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://cdn.uza.uz/2023/10/21/12/14/1sz68O8vRrYHkyXUA6BPWQDiEL2f0PJn_front.jpg",
      "source": "https://uza.uz/oz/posts/kohna-xovos-tepaligi-2500-yoshda_530849",
      "title": "Ko‘hna Xovos Archaeological Exhibition",
      "author": "uza.uz",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://yuz.uz/file/filestore/d11be2f0496c23cf1c4372a3a01d163b.png",
      "source": "https://yuz.uz/oz/news/xovos-tumanida-xotira-maydonini-hamda-olkashunoslik-muzeyi-rasman-ochildi",
      "title": "Xovos Local History Museum Exhibit",
      "author": "yuz.uz",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://cdn.uza.uz/2023/10/21/12/14/sRzgw9UyDATNYNuIXO6KTGg0JvX3t6iS_normal.jpg",
      "source": "https://uza.uz/oz/posts/kohna-xovos-tepaligi-2500-yoshda_530849",
      "title": "Ko‘hna Xovos — O‘zA fotoreportaji 1",
      "author": "O‘zA",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://cdn.uza.uz/2023/10/21/12/14/p0xmHa6jLTS6bP7mAzPMqAGiHGumgzil_front.jpg",
      "source": "https://uza.uz/oz/posts/kohna-xovos-tepaligi-2500-yoshda_530849",
      "title": "Ko‘hna Xovos — O‘zA fotoreportaji 2",
      "author": "O‘zA",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://cdn.uza.uz/2023/10/21/12/14/2PEKqsgMWZdI3Gfijc0KT4tlBKkQ2gKb_front.jpg",
      "source": "https://uza.uz/oz/posts/kohna-xovos-tepaligi-2500-yoshda_530849",
      "title": "Ko‘hna Xovos — O‘zA fotoreportaji 3",
      "author": "O‘zA",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    },
    {
      "url": "https://cdn.uza.uz/2023/10/21/12/14/hy6RnOutRqfUDmH09SnIPqIk0CrBu3HG_front.jpg",
      "source": "https://uza.uz/oz/posts/kohna-xovos-tepaligi-2500-yoshda_530849",
      "title": "Ko‘hna Xovos — O‘zA fotoreportaji 4",
      "author": "O‘zA",
      "license": "Source-linked photo; rights at source",
      "licenseUrl": ""
    }
  ]
};
// Public visitor information; original interface text and source-linked data.
const REGISTRY='https://lex.uz/uz/acts/-4543266';
const LAW='https://lex.uz/uz/acts/-97664';
const CULTURE='https://uzbekistan.travel/en/i/uzbekistan-regions/';
const ICH='https://ich.unesco.org/en/state/uzbekistan-UZ';
const regions=[
 ['and',L('Андижанская область','Andijon viloyati','Andijan region'),L('Андижан','Andijon','Andijan'),[
  L('Угощение гостя чаем и андижанским пловом.','Mehmonni choy va Andijon oshi bilan siylash.','Welcoming guests with tea and Andijan-style palov.'),
  L('Семейные торжества с музыкой и танцами; уважение к старшим.','Oilaviy tantanalarda kuy-qo‘shiq, raqs va kattalarga hurmat.','Family celebrations with music and dance, and respect for elders.'),
  L('Традиционные ремёсла и выступления канатоходцев.','An’anaviy hunarmandchilik va dorbozlik tomoshalari.','Traditional crafts and tightrope performances.')]],
 ['bux',L('Бухарская область','Buxoro viloyati','Bukhara region'),L('Бухара','Buxoro','Bukhara'),[
  L('Бухарское золотошвейное искусство и вышивка сюзане.','Buxoro zardo‘zligi va so‘zana kashtachiligi.','Bukhara gold embroidery and suzani needlework.'),
  L('Шашмаком и традиционные музыкальные вечера.','Shashmaqom va an’anaviy musiqa majlislari.','Shashmaqom and traditional musical gatherings.'),
  L('Угощение гостей бухарским пловом и чаем.','Mehmonlarni Buxoro oshi va choy bilan kutish.','Serving Bukhara palov and tea to guests.')]],
 ['jiz',L('Джизакская область','Jizzax viloyati','Jizzakh region'),L('Джизак','Jizzax','Jizzakh'),[
  L('Угощение джизакской самсой и местными лепёшками.','Jizzax somsasi va mahalliy non bilan mehmon kutish.','Sharing Jizzakh samsa and local flatbread with guests.'),
  L('Весенние праздники Навруз, сумаляк и игры.','Navro‘z sayillari, sumalak va xalq o‘yinlari.','Navruz spring festivities, sumalak and folk games.'),
  L('Гостеприимство в горных сёлах и семейные обычаи.','Tog‘ qishloqlarida mehmondo‘stlik va oilaviy udumlar.','Hospitality in mountain villages and family customs.')]],
 ['qas',L('Кашкадарьинская область','Qashqadaryo viloyati','Kashkadarya region'),L('Карши','Qarshi','Karshi'),[
  L('Исполнение дастанов народными сказителями — бахши.','Baxshilar tomonidan dostonlar ijro etilishi.','Epic storytelling by bakhshi performers.'),
  L('Приготовление тандыр-гушта и угощение гостей.','Tandir go‘shti tayyorlash va mehmon siylash.','Preparing tandir-roasted meat and sharing it with visitors.'),
  L('Семейные праздники, ковроткачество и народные песни.','Oilaviy bayramlar, gilamdo‘zlik va xalq qo‘shiqlari.','Family festivities, carpet weaving and folk songs.')]],
 ['nav',L('Навоийская область','Navoiy viloyati','Navoi region'),L('Навои','Navoiy','Navoi'),[
  L('Ковроткачество и вышивка в традициях Нураты.','Nurota gilamdo‘zligi va kashtachilik an’analari.','Nurata carpet weaving and embroidery traditions.'),
  L('Уважительное посещение святынь и источников.','Ziyoratgoh va buloqlarga hurmat bilan tashrif.','Respectful visits to sacred places and springs.'),
  L('Гостеприимство в сельских и степных общинах.','Qishloq va cho‘l hududlarida mehmondo‘stlik.','Hospitality in rural and steppe communities.')]],
 ['nam',L('Наманганская область','Namangan viloyati','Namangan region'),L('Наманган','Namangan','Namangan'),[
  L('Чустское ножевое ремесло и традиционные тюбетейки.','Chust pichoqchiligi va do‘ppido‘zlik.','Chust knife-making craft and traditional skullcap embroidery.'),
  L('Праздники цветов и культура садоводства.','Gullar bayrami va bog‘dorchilik madaniyati.','Flower festivals and gardening culture.'),
  L('Гостеприимство, чай и семейные торжества.','Mehmondo‘stlik, choy va oilaviy marosimlar.','Hospitality, tea and family celebrations.')]],
 ['sam',L('Самаркандская область','Samarqand viloyati','Samarkand region'),L('Самарканд','Samarqand','Samarkand'),[
  L('Самаркандский плов и знаменитые лепёшки.','Samarqand oshi va mashhur Samarqand noni.','Samarkand palov and distinctive local bread.'),
  L('Сюзане, вышивка и изготовление традиционной бумаги.','So‘zana, kashtachilik va an’anaviy qog‘oz tayyorlash.','Suzani, embroidery and traditional papermaking.'),
  L('Музыкальные и семейные праздники, уважение к паломникам.','Musiqiy va oilaviy bayramlar, ziyoratchilarga hurmat.','Music and family festivities, and respect for pilgrims.')]],
 ['sur',L('Сурхандарьинская область','Surxondaryo viloyati','Surkhandarya region'),L('Термез','Termiz','Termez'),[
  L('Бахши исполняют эпос и народные песни под домбру.','Baxshichilik, do‘mbira jo‘rligida doston va xalq qo‘shiqlari.','Bakhshi epic and folk-song performances accompanied by the dombra.'),
  L('Бойсунские обряды, народный костюм и ремёсла.','Boysun marosimlari, milliy kiyimlar va hunarmandchilik.','Boysun rituals, traditional clothing and handicrafts.'),
  L('Весенние праздники, кураш и коллективные угощения.','Bahor sayillari, kurash va jamoaviy dasturxonlar.','Spring festivals, kurash wrestling and communal meals.')]],
 ['sir',L('Сырдарьинская область','Sirdaryo viloyati','Syrdarya region'),L('Гулистан','Guliston','Gulistan'),[
  L('Навруз и совместное приготовление сумаляка.','Navro‘z va birgalikda sumalak tayyorlash.','Navruz and communal preparation of sumalak.'),
  L('Соседская взаимопомощь и хашар.','Qo‘ni-qo‘shnichilik, hashar va o‘zaro yordam.','Neighbourly cooperation and hashar community work.'),
  L('Угощение гостя плодами урожая, пловом и чаем.','Mehmonni hosil ne’matlari, osh va choy bilan kutish.','Welcoming guests with seasonal produce, palov and tea.')]],
 ['tov',L('Ташкентская область','Toshkent viloyati','Tashkent region'),L('Нурафшан','Nurafshon','Nurafshon'),[
  L('Семейные праздники и традиционное угощение пловом.','Oilaviy bayramlar va osh damlash udumi.','Family celebrations with traditional palov.'),
  L('Весенние гулянья, хашар и гостеприимство махалли.','Bahor sayillari, hashar va mahalla mehmondo‘stligi.','Spring festivities, hashar and mahalla hospitality.'),
  L('Паломнические обычаи Зангиаты; скромность и тишина.','Zangiota ziyoratiga oid odob: kamtarlik va osoyishtalik.','Pilgrimage etiquette at Zangiota: modesty and quiet.')]],
 ['far',L('Ферганская область','Farg‘ona viloyati','Fergana region'),L('Фергана','Farg‘ona','Fergana'),[
  L('Маргиланские ткани атлас и адрас, ткачество иката.','Marg‘ilon atlas va adras to‘qimachiligi.','Margilan atlas and adras ikat weaving.'),
  L('Риштанская керамика и ремесло ученик–мастер.','Rishton kulolchiligi va ustoz-shogird an’anasi.','Rishtan ceramics and master–apprentice craft traditions.'),
  L('Аския, народные песни и ферганский плов.','Askiya, xalq qo‘shiqlari va Farg‘ona oshi.','Askiya verbal humour, folk songs and Fergana palov.')]],
 ['xor',L('Хорезмская область','Xorazm viloyati','Khorezm region'),L('Ургенч','Urganch','Urgench'),[
  L('Танец лазги и самобытная хорезмская музыка.','Lazgi raqsi va Xorazm milliy kuylari.','Lazgi dance and distinctive Khorezm music.'),
  L('Гостям предлагают шивит-оши и тухум-барак.','Mehmonlarga shivit oshi va tuxum barak tortish.','Offering visitors shivit oshi and tukhum barak.'),
  L('Резьба по дереву, ковры и традиции семейных торжеств.','Yog‘och o‘ymakorligi, gilamchilik va oilaviy marosimlar.','Woodcarving, carpet weaving and family celebration traditions.')]],
 ['qq',L('Республика Каракалпакстан','Qoraqalpog‘iston Respublikasi','Republic of Karakalpakstan'),L('Нукус','Nukus','Nukus'),[
  L('Юрты, ткачество и национальная каракалпакская вышивка.','O‘tov, to‘qimachilik va qoraqalpoq milliy kashtachiligi.','Yurt-making, weaving and Karakalpak embroidery.'),
  L('Эпические сказания жырау и бахши, народные песни.','Jirov va baxshilar ijrosidagi dostonlar, xalq qo‘shiqlari.','Epic recitals by zhyrau and bakhshi, and folk songs.'),
  L('Гостеприимство, бешбармак и семейные обряды.','Mehmondo‘stlik, beshbarmoq va oilaviy marosimlar.','Hospitality, beshbarmak and family ceremonies.')]],
 ['tsh',L('Город Ташкент','Toshkent shahri','Tashkent city'),L('Ташкент','Toshkent','Tashkent'),[
  L('Махаллинская взаимопомощь, хашар и общее чаепитие.','Mahalla birdamligi, hashar va jamoa choyxo‘rligi.','Mahalla solidarity, hashar and tea gatherings.'),
  L('Ташкентский свадебный плов и традиция утреннего ош.','Toshkent to‘y oshi va nahorgi osh an’anasi.','Tashkent wedding palov and morning osh traditions.'),
  L('Приветствие старших, уважение к гостям и соседям.','Kattalarga salom berish, mehmon va qo‘shnilarga hurmat.','Greeting elders and respecting guests and neighbours.')]]
];
const monuments=[
 ['sam','Registon majmuasi','Площадь Регистан','Registan ensemble','Samarqand shahri','Madrasa',0],
 ['sam','Shohi Zinda majmuasi','Шахи-Зинда','Shah-i-Zinda','Samarqand shahri','Maqbara',16],
 ['sam','Go‘ri Amir maqbarasi','Гур-Эмир','Gur-e-Amir mausoleum','Samarqand shahri','Maqbara',17],
 ['sam','Bibixonim masjidi','Мечеть Биби-Ханым','Bibi-Khanym Mosque','Samarqand shahri','Masjid',42],
 ['bux','Poi Kalon majmuasi','Пои-Калян','Poi Kalyan ensemble','Buxoro shahri','Majmua',2],
 ['bux','Ark qal’asi','Крепость Арк','Ark Fortress','Buxoro shahri','Qal’a',43],
 ['bux','Ismoil Somoniy maqbarasi','Мавзолей Саманидов','Samanid Mausoleum','Buxoro shahri','Maqbara',44],
 ['bux','Labi Hovuz majmuasi','Ляби-Хауз','Lyabi Hauz ensemble','Buxoro shahri','Majmua',21],
 ['xor','Ichan qal’a','Ичан-Кала','Itchan Kala','Xiva shahri','Qal’a',1],
 ['xor','Kalta Minor','Кальта-Минар','Kalta Minor minaret','Xiva shahri','Minora',22],
 ['xor','Juma masjidi','Джума-мечеть','Juma Mosque','Xiva shahri','Masjid',23],
 ['xor','Toshhovli saroyi','Дворец Таш-Хаули','Tosh-Hovli Palace','Xiva shahri','Saroy',24],
 ['qas','Oqsaroy','Ак-Сарай','Ak-Saray Palace','Shahrisabz shahri','Saroy',3],
 ['qas','Ko‘k Gumbaz masjidi','Мечеть Кок-Гумбаз','Kok Gumbaz Mosque','Shahrisabz shahri','Masjid',47],
 ['qas','Dorut Tilovat majmuasi','Дорут-Тиловат','Dorut Tilovat complex','Shahrisabz shahri','Majmua',48],
 ['qq','Ayazqal’a','Аяз-кала','Ayaz Kala','Ellikqal’a tumani','Qal’a',4],
 ['qq','Tuproqqal’a','Топрак-кала','Toprak Kala','Ellikqal’a tumani','Qal’a',45],
 ['qq','Mizdaxkon majmuasi','Миздахкан','Mizdakhan necropolis','Xo‘jayli tumani','Majmua',46],
 ['far','Xudoyorxon saroyi','Дворец Худояр-хана','Khudoyar Khan Palace','Qo‘qon shahri','Saroy',5],
 ['far','Qo‘qon Jome masjidi','Соборная мечеть Коканда','Kokand Jami Mosque','Qo‘qon shahri','Masjid',40],
 ['far','Dahmayi Shohon','Дахма-и-Шахон','Dakhma-i-Shahan','Qo‘qon shahri','Maqbara',41],
 ['tsh','Hazrati Imom majmuasi','Хазрати Имам','Hazrati Imam complex','Olmazor tumani, Toshkent shahri','Majmua',6],
 ['tsh','Ko‘kaldosh madrasasi','Медресе Кукельдаш','Kukeldash Madrasa','Chorsu, Toshkent shahri','Madrasa',49],
 ['tsh','Shayxontohur majmuasi','Шейхантаур','Sheikhantaur ensemble','Shayxontohur tumani, Toshkent shahri','Majmua',38],
 ['tov','Zangiota majmuasi','Комплекс Зангиата','Zangiota complex','Zangiota tumani','Majmua',13],
 ['tov','Shohruxiya shahri xarobalari','Городище Шахрухия','Shahrukhiya archaeological site','Oqqo‘rg‘on tumani','Arxeologiya',51],
 ['sur','Sulton Saodat majmuasi','Султан Саодат','Sultan Saodat complex','Termiz shahri','Majmua',7],
 ['sur','Fayoztepa','Фаязтепа','Fayaz Tepe','Termiz tumani','Arxeologiya',35],
 ['sur','Qirq qiz qal’asi','Кырк-кыз','Kirk Kiz fortress','Termiz tumani','Qal’a',36],
 ['nav','Raboti Malik karvonsaroyi','Рабат-Малик','Rabati Malik caravanserai','Karmana tumani','Majmua',8],
 ['nav','Sarmishsoy qoyatosh rasmlari','Петроглифы Сармышсая','Sarmishsay petroglyphs','Navbahor tumani','Arxeologiya',31],
 ['nav','Chashma majmuasi','Чашма','Chashma complex','Nurota shahri','Majmua',32],
 ['and','Mingtepa shahri xarobalari','Мингтепа','Mingtepa archaeological site','Marhamat tumani','Arxeologiya',9],
 ['and','Jome majmuasi','Комплекс Джами','Jami complex','Andijon shahri','Majmua',27],
 ['nam','Axsikent shahri xarobalari','Ахсикент','Akhsikent archaeological site','To‘raqo‘rg‘on tumani','Arxeologiya',10],
 ['nam','Xo‘ja Amin maqbarasi','Мавзолей Ходжа Амин','Khoja Amin mausoleum','Namangan shahri','Maqbara',28],
 ['nam','Mulla Qirg‘iz madrasasi','Медресе Муллы Киргиза','Mulla Kyrgyz madrasa','Namangan shahri','Madrasa',29],
 ['jiz','Sa’d ibn Abu Vaqqos ziyoratgohi','Саъд ибн Абу Ваккас','Sa’d ibn Abu Waqqas shrine','G‘allaorol tumani, Avliyo qishlog‘i','Majmua',11],
 ['jiz','Parpi ota ziyoratgohi','Парпи-ота','Parpi Ota shrine','Zomin tumani','Majmua',50],
 ['sir','Yog‘ochli sardoba','Ёгочли сардоба','Yogochli Sardoba','Sardoba tumani','Majmua',14],
 ['sir','Qadimiy Xovos','Древний Хаваст','Ancient Khavast','Xovos tumani','Arxeologiya',15]
].map((m,i)=>({id:i,region:m[0],name:L(m[2],m[1],m[3]),address:m[4],type:m[5],image:m[6]}));
const typeNames={'Madrasa':L('Медресе','Madrasa','Madrasa'),'Maqbara':L('Мавзолей','Maqbara','Mausoleum'),'Masjid':L('Мечеть','Masjid','Mosque'),'Majmua':L('Комплекс','Majmua','Complex'),'Qal’a':L('Крепость','Qal’a','Fortress'),'Minora':L('Минарет','Minora','Minaret'),'Saroy':L('Дворец','Saroy','Palace'),'Arxeologiya':L('Археология','Arxeologiya','Archaeology')};
const lawCards=[
 ['183',L('Мелкое хулиганство','Mayda bezorilik','Petty hooliganism'),L('Не оскорбляйте людей и не нарушайте общественное спокойствие.','Jamoat joyida haqorat, so‘kinish va osoyishtalikni qasddan buzishdan saqlaning.','Do not insult people or deliberately disturb public peace.'),3,5,L('Либо административный арест до 15 суток.','Yoki 15 sutkagacha ma’muriy qamoq.','Or administrative detention for up to 15 days.')],
 ['187',L('Алкоголь в общественных местах','Jamoat joyida alkogol iste’moli','Alcohol consumption in public'),L('Не употребляйте алкоголь в запрещённых общественных местах; действуют законные исключения.','Alkogolni taqiqlangan jamoat joylarida iste’mol qilmang; qonuniy istisnolar mavjud.','Do not drink alcohol in prohibited public places; statutory exceptions apply.'),.5,.5,L('Повторно в течение года: 0,5–2 БРВ или арест до 15 суток.','Bir yil ichida takroran: 0,5–2 BHM yoki 15 sutkagacha ma’muriy qamoq.','Repeat within a year: 0.5–2 BCA or detention up to 15 days.')],
 ['56¹',L('Табак в общественных местах','Jamoat joyida tamaki iste’moli','Tobacco use in public'),L('Курите только в специально отведённых местах, где это разрешено.','Tamaki faqat ruxsat etilgan maxsus joylarda iste’mol qilinadi.','Use tobacco only in permitted designated areas.'),1/3,1/3,L('На борту воздушного судна — 2 БРВ.','Havo kemasida — 2 BHM.','On aircraft: 2 BCA.')],
 ['192',L('Нарушение тишины','Maishiy shovqin','Excessive noise'),L('Соблюдайте тишину 23:00–07:00, в выходные и установленные нерабочие праздники 22:00–09:00.','23:00–07:00, dam olish va ishlanmaydigan bayram kunlari 22:00–09:00 oralig‘ida osoyishtalikni saqlang.','Observe quiet hours 23:00–07:00, and 22:00–09:00 on weekends and statutory non-working holidays.'),3,5,L('Повторно в течение года для граждан: 5–7 БРВ; для должностных лиц отдельные санкции.','Fuqaroga bir yil ichida takroran: 5–7 BHM; mansabdor shaxslarga boshqa sanksiya.','Repeat within one year for individuals: 5–7 BCA; separate penalties for officials.')],
 ['194',L('Законные требования сотрудника ОВД','IIO xodimining qonuniy talabi','Lawful police instructions'),L('Выполняйте законные требования уполномоченных сотрудников; можно попросить объяснить основание.','Vakolatli xodimning qonuniy talablarini bajaring; talabning asosini tushuntirishni so‘rashingiz mumkin.','Comply with lawful instructions; you may ask the officer to explain the grounds.'),5,12,L('Повторно в течение года: 12–30 БРВ или до 15 суток ареста; отдельная норма для водителей.','Bir yil ichida takroran: 12–30 BHM yoki 15 sutkagacha ma’muriy qamoq; haydovchilar uchun alohida norma.','Repeat within a year: 12–30 BCA or detention up to 15 days; separate rule for drivers.')],
 ['91¹',L('Выброс отходов вне установленных мест','Belgilanmagan joyga chiqindi tashlash','Dumping waste in unauthorised places'),L('Выбрасывайте бытовые и строительные отходы в предназначенных местах.','Maishiy va qurilish chiqindilarini belgilangan joyga tashlang.','Dispose of household and construction waste in designated places.'),3,5,L('Для должностных лиц предусмотрены другие суммы.','Mansabdor shaxslarga boshqa miqdorlar belgilangan.','Different amounts apply to officials.')],
 ['64',L('Охрана культурного наследия','Madaniy merosni muhofaza qilish','Protection of cultural heritage'),L('Не нарушайте правила использования и охраны охраняемых памятников.','Davlat muhofazasidagi obidalardan foydalanish va ularni muhofaza qilish qoidalariga rioya qiling.','Respect rules for using and protecting designated heritage sites.'),30,50,L('Для должностных лиц и отдельных действий предусмотрены другие санкции.','Mansabdor shaxslar va alohida harakatlar uchun boshqa sanksiyalar mavjud.','Separate sanctions apply to officials and certain actions.')]
];
let heritageRegion='all',heritageQuery='',traditionRegion='',lawQuery='';
const regionBy=id=>regions.find(r=>r[0]===id);
const external=(url,label,cls='chip')=>'<a class="'+cls+'" href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">'+esc(label)+'</a>';
const mapLink=m=>'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(m.name.en+', '+m.address+', '+regionBy(m.region)[1].en+', Uzbekistan');
const searchPhoto=m=>'https://commons.wikimedia.org/w/index.php?search='+encodeURIComponent(m.name.en+' Uzbekistan')+'&title=Special:MediaSearch&type=image';
const regionLabel=(id)=>tr(regionBy(id)?.[1]);
const simpleSearch=s=>String(s).toLowerCase().replace(/[‘’ʻʼ]/g,"'");
function publicHeading(title,desc){return '<div class="page-head"><h1>'+esc(title)+'</h1><p>'+esc(desc)+'</p></div>'}
function publicNav(){return '<div class="visitor-tabs">'+[
 ['heritage',t('Памятники','Tarixiy obidalar','Historical monuments')],['laws',t('Порядок и законы','Jamoat tartibi','Public order')],['traditions',t('Регионы и традиции','Hududlar va urf-odatlar','Regions & customs')]
 ].map(([v,l])=>'<button class="chip '+(view===v?'active':'')+'" data-nav="'+v+'">'+esc(l)+'</button>').join('')+'</div>'}
function regionSelect(id,value){return '<select class="formselect" id="'+id+'" aria-label="'+t('Регион','Hudud','Region')+'"><option value="all">'+t('Все регионы','Barcha hududlar','All regions')+'</option>'+regions.map(r=>'<option value="'+r[0]+'" '+(value===r[0]?'selected':'')+'>'+esc(tr(r[1]))+'</option>').join('')+'</select>'}
function photoMarkup(m){const p=heritagePhotos[m.image];return '<div class="heritage-photo">'+(p?'<a href="'+esc(p.source)+'" target="_blank" rel="noopener noreferrer" aria-label="'+t('Источник фотографии','Surat manbasi','Photo source')+'"><img src="'+esc(p.url)+'" loading="lazy" decoding="async" alt="'+esc(tr(m.name))+'" data-photo-id="'+m.image+'" data-photo-attempt="0" onerror="retryHeritagePhoto(this)"></a>':'')+'<div class="photo-fallback" '+(p?'hidden':'')+'><span>▧</span>'+external(searchPhoto(m),t('Найти фото','Suratlarni ko‘rish','Find photos'))+'</div></div>'}
function retryHeritagePhoto(img){
 const p=heritagePhotos[img.dataset.photoId],i=Number(img.dataset.photoAttempt||0),next=p?.alternatives?.[i],a=img.closest('a');
 if(next){img.dataset.photoAttempt=String(i+1);a.href=next.source;const credit=img.closest('article')?.querySelector('.photo-credit');if(credit){credit.href=next.source;credit.textContent=t('Источник фото','Surat manbasi','Photo source')+' · '+next.domain;}img.src=next.url;return}
 a.hidden=true;img.closest('.heritage-photo').querySelector('.photo-fallback').hidden=false;
}
function monumentMarkup(){const q=simpleSearch(heritageQuery.trim());const list=monuments.filter(m=>(heritageRegion==='all'||m.region===heritageRegion)&&(!q||simpleSearch(Object.values(m.name).join(' ')+' '+m.address+' '+regionLabel(m.region)).includes(q)));return '<div class="heritage-count">'+list.length+' '+t('объектов в подборке','ta obida katalogda','monuments in this selection')+'</div>'+(list.length?'<div class="heritage-grid">'+list.map(m=>'<article class="card heritage-card">'+photoMarkup(m)+'<div class="heritage-info"><span class="tiny">'+esc(regionLabel(m.region))+' · '+esc(tr(typeNames[m.type]))+'</span><h3>'+esc(tr(m.name))+'</h3><p>📍 '+esc(m.address)+', Uzbekistan</p><div class="heritage-actions">'+external(mapLink(m),t('На карте','Xaritada','View map'),'btn')+galleryMarkup(m)+'</div>'+(heritagePhotos[m.image]?'<a class="photo-credit" target="_blank" rel="noopener noreferrer" href="'+esc(heritagePhotos[m.image].source)+'">'+t('Источник фото','Surat manbasi','Photo source')+' · '+esc(heritagePhotos[m.image].domain)+'</a>':'')+'</div></article>').join('')+'</div>':'<div class="empty">'+t('Ничего не найдено','Hech narsa topilmadi','No results found')+'</div>')}
function heritagePage(){return '<main class="wrap visitor-main">'+publicHeading(t('Исторические памятники Узбекистана','O‘zbekiston tarixiy obidalari','Historical monuments of Uzbekistan'),t('Откройте памятники, святыни и древние города во всех 14 регионах.','14 hududdagi obidalar, ziyoratgohlar va qadimiy shaharlarni kashf eting.','Explore monuments, shrines and ancient cities across all 14 regions.'))+publicNav()+'<div class="visitor-banner"><div><h2>'+t('Национальный реестр','Milliy ro‘yxat','National register')+'</h2><p>'+t('Здесь представлена туристическая подборка. Полный официальный список объектов и их адреса — в приложении №1 к постановлению №846.','Bu yerda sayyohlar uchun saralangan katalog. Barcha rasmiy obyektlar va manzillar 846-son qarorning 1-ilovasida.','This is a curated visitor catalogue. The complete official list and addresses are in Annex 1 of Resolution No. 846.')+'</p></div>'+external(REGISTRY,t('Весь официальный список','To‘liq rasmiy ro‘yxat','Complete official register'),'btn outline')+'</div><div class="catalog-controls"><input id="heritageSearch" value="'+esc(heritageQuery)+'" placeholder="'+t('Поиск памятника или места…','Obida yoki joy nomini qidiring…','Search monument or place…')+'" aria-label="'+t('Поиск','Qidiruv','Search')+'">'+regionSelect('heritageRegion',heritageRegion)+'</div><div id="monumentResults">'+monumentMarkup()+'</div><p class="tiny">'+external(CULTURE,t('Национальный туристический портал','Milliy turizm portali','National tourism portal'))+' '+t('Проверяйте доступность и часы работы перед посещением.','Tashrifdan avval kirish imkoniyati va ish vaqtini tekshiring.','Check access and opening hours before visiting.')+'</p></main>'}
function traditionMarkup(){if(!traditionRegion)return '<div class="region-grid">'+regions.map(r=>'<button class="card region-card" data-region="'+r[0]+'"><span class="region-symbol">◈</span><h3>'+esc(tr(r[1]))+'</h3><p>'+esc(tr(r[2]))+'</p><span class="tool-open">'+t('Традиции региона','Urf-odatlarni ko‘rish','Explore customs')+'</span></button>').join('')+'</div>';const r=regionBy(traditionRegion);return '<button class="chip" id="allRegions">'+t('Все регионы','Barcha hududlar','All regions')+'</button><section class="card tradition-detail"><div><span class="badge blue">'+esc(tr(r[2]))+'</span><h2>'+esc(tr(r[1]))+'</h2></div><h3>'+t('Традиции и обычаи','Urf-odatlar va an’analar','Traditions and customs')+'</h3><div class="tradition-items">'+r[3].map((x,i)=>'<div><span class="custom-icon">'+['☕','◈','♫'][i]+'</span><p>'+esc(tr(x))+'</p></div>').join('')+'</div><div class="notice safe">'+t('Обычаи различаются в разных семьях и общинах. Спросите разрешение перед съёмкой, уважайте местные правила одежды на святынях и не нарушайте частную жизнь.','Udumlar oila va mahallaga qarab farqlanadi. Suratga olishdan oldin ruxsat so‘rang, ziyoratgohlarda kiyinish qoidalariga va shaxsiy hayotga hurmat bilan yondashing.','Customs vary by family and community. Ask before taking photos, respect dress guidance at sacred places, and respect privacy.')+'</div><button class="btn" data-region-monuments="'+r[0]+'">'+t('Памятники региона','Hududdagi tarixiy obidalar','Region’s monuments')+'</button></section>'}
function traditionsPage(){return '<main class="wrap visitor-main">'+publicHeading(t('Регионы, обычаи и традиции','Hududlar, urf-odatlar va an’analar','Regions, customs and traditions'),t('12 областей, Республика Каракалпакстан и Ташкент.','12 viloyat, Qoraqalpog‘iston Respublikasi va Toshkent shahri.','12 regions, the Republic of Karakalpakstan and Tashkent city.'))+publicNav()+'<div id="traditionResults">'+traditionMarkup()+'</div><p class="tiny">'+t('Дополнительные источники:','Qo‘shimcha manbalar:','Further sources:')+' '+external(CULTURE,'Uzbekistan Travel')+' '+external(ICH,'UNESCO')+'</p></main>'}
function lawAmount(n){return Math.round(n*440000).toLocaleString('uz-UZ')}
function bhmText(n){return n===1/3?'⅓':n.toLocaleString('uz-UZ')}
function lawMarkup(){const q=simpleSearch(lawQuery.trim()),list=lawCards.filter(r=>!q||simpleSearch(r[0]+' '+Object.values(r[1]).join(' ')+' '+Object.values(r[2]).join(' ')).includes(q));return list.length?'<div class="law-grid">'+list.map(r=>'<article class="card legal-card"><div class="law-top"><span class="badge blue">'+r[0]+' '+t('статья','modda','Article')+'</span><span class="tiny">'+t('КоАО','MJtK','Administrative Code')+'</span></div><h3>'+esc(tr(r[1]))+'</h3><p>'+esc(tr(r[2]))+'</p><div class="fine"><span>'+t('Штраф для граждан (основной состав)','Fuqarolar uchun jarima (asosiy tarkib)','Fine for individuals (basic offence)')+'</span><strong>'+bhmText(r[3])+(r[4]!==r[3]?'–'+bhmText(r[4]):'')+' '+t('БРВ','BHM','BCA')+'</strong><b>≈ '+lawAmount(r[3])+(r[4]!==r[3]?' – '+lawAmount(r[4]):'')+' UZS</b></div><p class="tiny">'+esc(tr(r[5]))+'</p>'+external(LAW,t('Действующий текст закона','Qonunning amaldagi matni','Current legal text'))+'</article>').join('')+'</div>':'<div class="empty">'+t('Ничего не найдено','Hech narsa topilmadi','No results found')+'</div>'}
function lawsPage(){return '<main class="wrap visitor-main">'+publicHeading(t('Общественный порядок и законы','Jamoat tartibi va qonunlar','Public order and laws'),t('Основные нормы для жителей и туристов, статьи и административные штрафы.','Aholi va turistlar uchun muhim qoidalar, moddalar va ma’muriy jarimalar.','Key rules for residents and tourists, legal articles and administrative fines.'))+publicNav()+'<div class="visitor-banner"><div><h2>1 '+t('БРВ','BHM','BCA')+' = 440 000 UZS</h2><p>'+t('С 1 сентября 2026 г. (УП-115). Суммы рассчитаны ориентировочно и могут измениться.','2026-yil 1-sentabrdan (PF-115). So‘mdagi hisoblar taxminiy va o‘zgarishi mumkin.','Effective 1 September 2026 (PF-115). Converted amounts are approximate and may change.')+'</p></div>'+external('https://www.lex.uz/uz/bhm',t('Калькулятор БРВ','BHM kalkulyatori','Official BCA calculator'),'btn outline')+'</div><div class="notice">'+t('Справочная информация на 21.12.2026, не юридическая консультация. Учитывайте состав правонарушения, исключения и актуальную редакцию закона.','21.12.2026 holatidagi ma’lumotnoma, yuridik maslahat emas. Huquqbuzarlik tarkibi, istisnolar va qonunning amaldagi tahririni tekshiring.','Reference information as of 21 Dec 2026, not legal advice. Check the elements, exceptions and current text of the law.')+'</div><div class="catalog-controls"><input id="lawSearch" value="'+esc(lawQuery)+'" placeholder="'+t('Поиск по правилу или статье…','Qoida yoki modda bo‘yicha qidiring…','Search a rule or article…')+'" aria-label="'+t('Поиск','Qidiruv','Search')+'">'+external(LAW,t('Полный Кодекс','To‘liq kodeks','Full Code'),'btn outline')+'</div><div id="lawResults">'+lawMarkup()+'</div></main>'}
document.addEventListener('input',e=>{if(e.target.id==='heritageSearch'){heritageQuery=e.target.value;$('#monumentResults').innerHTML=monumentMarkup()}if(e.target.id==='lawSearch'){lawQuery=e.target.value;$('#lawResults').innerHTML=lawMarkup()}});
document.addEventListener('change',e=>{if(e.target.id==='heritageRegion'){heritageRegion=e.target.value;$('#monumentResults').innerHTML=monumentMarkup()}});
document.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.region){traditionRegion=b.dataset.region;$('#traditionResults').innerHTML=traditionMarkup();window.scrollTo({top:0,behavior:'smooth'})}if(b.id==='allRegions'){traditionRegion='';$('#traditionResults').innerHTML=traditionMarkup()}if(b.dataset.regionMonuments){heritageRegion=b.dataset.regionMonuments;heritageQuery='';navigate('heritage')}});

function galleryMarkup(m){
 const photos=(GALLERY[m.image]||[]).filter(p=>!/(layout|architectural model|chevrolet taxi|flag|diagram)/i.test(p.title)).slice(0,8);
 const label=t('Фотографии','Suratlar','Photos');
 return '<details class="gallery-toggle"><summary>'+label+' · '+photos.length+'</summary><div class="gallery">'+photos.map(p=>'<figure><a href="'+esc(p.source)+'" target="_blank" rel="noopener noreferrer"><img src="'+esc(p.url)+'" data-original="'+esc(p.original||'')+'" loading="lazy" decoding="async" alt="'+esc(p.title)+'" onerror="retryGalleryPhoto(this)"></a><figcaption>'+external(p.source,p.author||'Wikimedia Commons','photo-credit')+' · '+esc(p.license)+'</figcaption></figure>').join('')+'</div>'+(photos.length<5?'<p class="tiny">'+t('Пока доступно меньше 5 проверенных фотографий.','Hozircha 5 tadan kam manbali surat mavjud.','Fewer than 5 sourced photos are currently available.')+'</p>':'')+external(searchPhoto(m),t('Другие фотографии','Boshqa suratlar','More photos'))+'</details>';
}

function retryGalleryPhoto(img){
 const alt=img.dataset.original;
 if(alt&&!img.dataset.tried){img.dataset.tried='1';img.src=alt;return}
 img.hidden=true;const a=img.parentElement;
 if(!a.querySelector('.photo-unavailable')){const label=document.createElement('span');label.className='photo-unavailable';label.textContent=t('Фото у источника','Suratni manbada ko‘rish','View photo at source');a.append(label)}
}

const chatLanguages={uz:'O‘zbekcha',ru:'Русский',en:'English',zh:'中文',ar:'العربية',tr:'Türkçe',fr:'Français',de:'Deutsch',es:'Español',ja:'日本語',ko:'한국어',hi:'हिन्दी',kk:'Қазақша',tg:'Тоҷикӣ',ky:'Кыргызча',fa:'فارسی',it:'Italiano',pt:'Português',id:'Indonesia',uk:'Українська'};
let chatRoom=new URL(location.href).searchParams.get('chat')||'',chatLanguage=lang,chatPoll=null,chatData=null,chatBusy=false,chatError='',chatTranslated=new Map(),chatPending=new Set(),chatRetry=new Map(),chatSession=0;
const chatHref=()=>appBase+'?view=qr&chat='+encodeURIComponent(chatRoom);
const roomValid=r=>/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(r);
const chatPost=(path,body)=>api('/api/chat/'+path,{method:'POST',body:JSON.stringify(body)});
const flag=c=>String.fromCodePoint(...[...c].map(x=>127397+x.charCodeAt(0)));
function countryOptions(value){
 let display;try{display=new Intl.DisplayNames([lang],{type:'region'})}catch{}
 return '<option value="">'+t('Выберите страну','Davlatni tanlang','Choose country')+'</option>'+COUNTRIES.map(c=>[c,display?.of(c)||c]).sort((a,b)=>a[1].localeCompare(b[1],lang)).map(([c,n])=>'<option value="'+c+'" '+(c===value?'selected':'')+'>'+flag(c)+' '+esc(n)+'</option>').join('')
}
function chatSetRoom(id){
 chatRoom=id;chatData=null;chatError='';chatTranslated.clear();chatPending.clear();chatRetry.clear();chatSession++;
 const u=new URL(location.href);u.search='';u.searchParams.set('view','qr');if(id)u.searchParams.set('chat',id);history.replaceState({},'',u)
}
function chatStop(){clearInterval(chatPoll);chatPoll=null}
function chatPage(){
 if(!isRegistered())return authPage();
 const valid=roomValid(chatRoom)
 return '<main class="wrap"><div class="page-head"><h1>'+t('Общение','Muloqot','Communication')+'</h1><p>'+t('Приватная комната для 2–3 участников','2–3 ishtirokchi uchun taklif havolali xona','Invitation-only room for 2–3 participants')+'</p></div><section class="card"><div class="notice">'+t('Приглашение действует 10 минут. Сообщения пока без перевода. Не вводите чувствительные данные.','Taklif 10 daqiqa amal qiladi. Xabarlar hozircha tarjimasiz. Maxfiy ma’lumot yozmang.','Invitation valid for 10 minutes. Messages are not translated yet. Do not enter sensitive data.')+'</div><div class="field"><label for="chatLanguage">'+t('Ваш язык','Sizning tilingiz','Your language')+'</label><select class="formselect" id="chatLanguage">'+Object.entries(chatLanguages).map(([k,n])=>'<option value="'+k+'" '+(k===chatLanguage?'selected':'')+'>'+esc(n)+'</option>').join('')+'</select></div>'+(valid?'<div id="chatInvite"></div><div id="chatMembers" class="tiny"></div><div id="chatLog" class="live-chat-log" aria-live="polite"></div><form id="chatSend"><div class="field"><label for="chatText">'+t('Сообщение','Xabar','Message')+'</label><textarea id="chatText" maxlength="500" rows="3" required></textarea></div><button class="btn full" id="chatSendButton" type="submit">'+t('Отправить','Yuborish','Send')+'</button></form><div class="actions"><button id="chatLeave" class="chip">'+t('Вернуться','Orqaga','Back')+'</button><button id="chatClose" class="chip" hidden>'+t('Закрыть для всех','Xonani yopish','Close for everyone')+'</button></div>':'<button class="btn full" id="chatCreate">'+t('Создать комнату и QR','Muloqot xonasi va QR yaratish','Create room and QR')+'</button>')+'<p id="chatStatus" role="status" class="tiny">'+esc(chatError)+'</p></section></main>'
}
async function chatStart(){
 chatStop();if(view!=='qr'||!isRegistered()||!roomValid(chatRoom))return;
 const id=chatRoom;try{
 await chatPost('join',{room:id,language:chatLanguage});if(view!=='qr'||chatRoom!==id)return;
 const qr=qrcode(0,'M');qr.addData(chatHref());qr.make();
 $('#chatInvite').innerHTML='<div class="chat-invite"><img alt="Muloqot QR" src="'+qr.createDataURL(5,20)+'"><div><h3>'+t('Пригласите участников','Ishtirokchilarni taklif qiling','Invite participants')+'</h3><p>'+t('Откройте камеру и сканируйте QR. До 3 участников.','Telefon kamerasida QR-kodni skanerlang. Eng ko‘pi 3 ishtirokchi.','Scan this QR with a phone camera. Up to 3 participants.')+'</p><button id="chatCopy" class="btn outline">'+t('Копировать ссылку','Havolani nusxalash','Copy invitation')+'</button></div></div>';
 await chatRead();chatPoll=setInterval(chatRead,3500)
 }catch(e){chatError=e.message;const el=$('#chatStatus');if(el)el.textContent=chatError;const form=$('#chatSend');if(form)form.hidden=true}
}
async function chatRead(){
 if(chatBusy||view!=='qr'||!roomValid(chatRoom))return;
 chatBusy=true;const id=chatRoom,seq=chatSession;
 try{
 const d=await api('/api/chat/read?room='+id);if(chatRoom!==id||seq!==chatSession||view!=='qr')return;
 chatData=d;chatLanguage=d.language;const selector=$('#chatLanguage');if(selector&&document.activeElement!==selector)selector.value=d.language;
 $('#chatMembers').textContent=t('Приватная комната · до 3 участников','Maxfiy xona · 3 ishtirokchigacha','Private room · up to 3 participants');
 $('#chatClose').hidden=!d.owner;
 $('#chatSend').hidden=false;
 const log=$('#chatLog'),near=log.scrollHeight-log.scrollTop-log.clientHeight<60;
 log.innerHTML=d.messages.map(m=>{
 const k=m.id+':'+d.language,trans=m.language===d.language?null:m.translated||chatTranslated.get(k);
 return '<div class="chat-msg '+(m.mine?'mine':'')+'"><strong>'+esc(m.name)+'</strong> <small>'+esc(chatLanguages[m.language]||m.language)+'</small><p>'+esc(m.body)+'</p>'+(m.language!==d.language?'<div class="chat-translation"><small>'+t('Перевод','Tarjima','Translation')+'</small><p>'+esc(trans||(chatRetry.has(k)?t('Перевод временно недоступен. Повторяем…','Tarjima vaqtincha mavjud emas. Qayta urinilmoqda…','Translation temporarily unavailable. Retrying…'):t('Переводится…','Tarjima qilinmoqda…','Translating…')))+'</p></div>':'')+'</div>'
 }).join('')||'<p class="empty">'+t('Начните разговор','Birinchi xabarni yozing','Start the conversation')+'</p>';
 if(near)log.scrollTop=log.scrollHeight;
 const pending=d.messages.filter(m=>m.language!==d.language&&!m.translated&&!chatTranslated.has(m.id+':'+d.language)&&!chatPending.has(m.id+':'+d.language)&&(chatRetry.get(m.id+':'+d.language)||0)<=Date.now()).slice(0,3)
 for(const m of pending){
  const k=m.id+':'+d.language;chatPending.add(k);
  chatTranslateMessage(id,m,d.language,seq).finally(()=>{if(seq===chatSession)chatPending.delete(k)})
 }
 }catch(e){if(view==='qr'&&chatRoom===id){$('#chatStatus').textContent=e.message;chatStop()}}finally{chatBusy=false}
}
// Server translation is shared for participants with the same target language.
 // If the service fails, try supported on-device translation and the existing online provider.
async function chatTranslateMessage(){ /* External translation disabled for private chat. */ }
document.addEventListener('click',async e=>{
 const id=e.target.closest('button')?.id;
 if(!['chatCreate','chatCopy','chatLeave','chatClose'].includes(id))return;
 if(id==='chatCopy')return copy(chatHref());
 if(id==='chatLeave'){chatSetRoom('');render();return}
 try{
 if(id==='chatCreate'){const b=$('#chatCreate');b.disabled=true;const r=await chatPost('create',{language:chatLanguage});chatSetRoom(r.room);render()}
 if(id==='chatClose'&&confirm(t('Закрыть комнату?','Xonani barcha uchun yopasizmi?','Close this room for everyone?'))){await chatPost('close',{room:chatRoom});chatSetRoom('');render()}
 }catch(err){$('#chatStatus').textContent=err.message;const b=$('#chatCreate');if(b)b.disabled=false}
});
document.addEventListener('submit',async e=>{
 if(e.target.id!=='chatSend')return;e.preventDefault();const text=$('#chatText').value.trim();if(!text)return;
 const b=$('#chatSendButton');b.disabled=true;try{await chatPost('send',{room:chatRoom,text,consent:false});$('#chatText').value='';await chatRead()}catch(err){$('#chatStatus').textContent=err.message}finally{b.disabled=false}
});
document.addEventListener('change',async e=>{
 if(e.target.id!=='chatLanguage')return;chatLanguage=e.target.value;
 if(chatData){try{await chatPost('language',{room:chatRoom,language:chatLanguage});chatRead()}catch(err){$('#chatStatus').textContent=err.message}}
});

function authForm(){
 const reg=authMode==='register';
 return '<div class="auth-tabs" role="group" aria-label="'+t('Режим входа','Kirish turi','Account access')+'"><button class="btn '+(!reg?'':'outline')+'" data-auth-mode="login">'+t('Вход','Kirish','Sign in')+'</button><button class="btn '+(reg?'':'outline')+'" data-auth-mode="register">'+t('Регистрация','Ro‘yxatdan o‘tish','Register')+'</button></div><form id="localAuth" class="local-auth">'+(reg?'<div class="field"><label for="authName">'+t('Ф.И.О.','F.I.Sh.','Full name')+'</label><input id="authName" name="name" autocomplete="name" maxlength="60" minlength="2" required></div><div class="field"><label for="authCountry">'+t('Страна','Davlat','Country')+'</label><select id="authCountry" name="country" class="formselect" required>'+countryOptions('')+'</select></div>':'')+'<div class="field"><label for="authEmail">Email / Gmail</label><input type="email" name="email" id="authEmail" placeholder="example@gmail.com" autocomplete="username" maxlength="254" required></div><div class="field"><label for="authPassword">'+t('Пароль TILPASS','TILPASS paroli','TILPASS password')+'</label><input id="authPassword" name="password" type="password" autocomplete="'+(reg?'new-password':'current-password')+'" minlength="'+(reg?15:1)+'" maxlength="128" required></div>'+(reg?'<p class="tiny">'+t('Минимум 15 символов. Используйте уникальную парольную фразу.','Kamida 15 belgi. Boshqa joyda ishlatmagan maxfiy iborani tanlang.','At least 15 characters. Choose a unique passphrase.')+'</p><div class="field"><label for="authConfirm">'+t('Повторите пароль','Parolni takrorlang','Confirm password')+'</label><input type="password" name="confirm" id="authConfirm" autocomplete="new-password" minlength="15" maxlength="128" required></div>':'')+'<p id="authError" class="auth-error" role="alert"></p><button id="authSubmit" class="btn full" type="submit">'+(reg?t('Создать аккаунт','Akkaunt yaratish','Create account'):t('Войти','Kirish','Sign in'))+'</button></form>'
}
function authError(msg){return ({
'invalid-fields':t('Проверьте введённые данные','Kiritilgan ma’lumotlarni tekshiring','Check your information'),
'wrong-credentials':t('Неверный email или пароль','Email yoki parol noto‘g‘ri','Incorrect email or password'),
'registration-unavailable':t('Регистрация не удалась. Если есть аккаунт, войдите.','Ro‘yxatdan o‘tib bo‘lmadi. Akkauntingiz bo‘lsa, kiring.','Could not register. If you have an account, sign in.'),
'rate-limit':t('Слишком много попыток. Повторите через 15 минут.','Urinishlar ko‘p. 15 daqiqadan keyin qayta urinib ko‘ring.','Too many attempts. Retry in 15 minutes.')
})[msg]||t('Сервис временно недоступен. Повторите попытку.','Xizmat vaqtincha mavjud emas. Qayta urinib ko‘ring.','Service temporarily unavailable. Try again.')}
document.addEventListener('click',async e=>{
 const mode=e.target.closest('[data-auth-mode]')?.dataset.authMode;
 if(mode){authMode=mode;render();return}
 if(e.target.closest('[data-auth-open]')){authMode='login';if(publicViews.has(view))navigate('profile');else render();return}
 if(e.target.closest('#localSignOut')){
  const b=$('#localSignOut');b.disabled=true;
  try{await api('/api/auth/logout',{method:'POST',body:'{}'});vpReset();vpHistory=null;vpConsent=false;chatStop();chatRoom='';chatData=null;chatTranslated.clear();chatPending.clear();chatSession++;account={loading:false,authenticated:false,profile:null};historyItems=[];citizenItems=[];items=[];deskCode='';authMode='login';navigate('home')}catch(err){b.disabled=false;show(authError(err.message))}
 }
});
document.addEventListener('submit',async e=>{
 if(e.target.id!=='localAuth')return;e.preventDefault();
 const form=e.target,b=$('#authSubmit'),err=$('#authError'),f=new FormData(form);
 if(authMode==='register'&&f.get('password')!==f.get('confirm')){err.textContent=t('Пароли не совпадают','Parollar bir-biriga mos emas','Passwords do not match');return}
 b.disabled=true;err.textContent='';
 try{
  const action=authMode==='register'?'register':'login';
  const data={email:f.get('email'),password:f.get('password'),name:f.get('name'),country:f.get('country'),language:lang};
  const authResult=await api('/api/auth/'+action,{method:'POST',body:JSON.stringify(data)}); if(authResult.pendingConfirmation){form.reset();err.textContent=t('Подтвердите email по ссылке в письме, затем войдите.','Emailni tasdiqlang, keyin kiring.','Confirm your email, then sign in.');return;}
  await bootAccount();
  if(!account.authenticated){const n=$('#authError');if(n)n.textContent=t('Разрешите cookies для входа','Kirish uchun cookie fayllariga ruxsat bering','Allow cookies to sign in');}
 }catch(error){if(err.isConnected)err.textContent=authError(error.message)}finally{b.disabled=false}
});

let staffAuthenticated=false,staffReady=false,staffItems=[],staffActive='',staffTimer=null,staffBusy=false;
async function staffBoot(){try{staffAuthenticated=(await api('/api/staff/me')).authenticated}catch{}staffReady=true;staffRender();if(staffAuthenticated)staffRefresh()}
function staffRender(){
 clearInterval(staffTimer);
 const title='<header class="nav"><div class="wrap navin"><div class="brand">'+logo()+'</div><b>Xodim kabineti</b>'+(staffAuthenticated?'<button class="btn outline" id="staffLogout">Chiqish</button>':'')+'</div></header>';
 $('#app').innerHTML=title+'<main class="wrap"><div class="page-head"><h1>Turistik politsiya · Xodim kabineti</h1><p>Sinov murojaatlari avtomatik keladi. Bu rasmiy tezkor xizmat emas.</p></div>'+(!staffReady?'<div class="card">Tekshirilmoqda…</div>':!staffAuthenticated?'<section class="card" style="max-width:480px;margin:auto"><form id="staffForm"><div class="field"><label for="staffUser">Login</label><input id="staffUser" autocomplete="username" required></div><div class="field"><label for="staffPass">Parol</label><input id="staffPass" type="password" autocomplete="current-password" required></div><p id="staffError" class="auth-error" role="alert"></p><button class="btn full" type="submit">Kirish</button></form></section>':'<div class="layout"><section class="card"><div class="sectionhead"><h2>Kelgan murojaatlar</h2><button class="chip" id="staffRefresh">Yangilash</button></div><p id="staffCount" class="tiny"></p><div id="staffList"></div></section><section class="card" id="staffDetail"><h2>Murojaatni tanlang</h2><p>Asl xabar va tarjimasi shu yerda ko‘rinadi.</p></section></div>')+'</main>';
 if(staffAuthenticated){staffList();staffDetail();staffTimer=setInterval(staffRefresh,3500)}
}
async function staffRefresh(){if(!staffAuthenticated||staffBusy)return;staffBusy=true;try{staffItems=(await api('/api/staff/inbox')).items;staffList();if(!$('#staffReply')||!staffActive)staffDetail()}catch(e){if($('#staffCount'))$('#staffCount').textContent='Yangilashda xato. Qayta kirishni sinab ko‘ring.';if(e.message==='Staff sign-in required'){staffAuthenticated=false;staffItems=[];staffActive='';staffRender()}}finally{staffBusy=false}}
function staffList(){if(!$('#staffList'))return;$('#staffCount').textContent=staffItems.length+' jami · '+staffItems.filter(x=>x.status==='new').length+' yangi';$('#staffList').innerHTML=staffItems.map(x=>'<button class="ticket '+(x.id===staffActive?'active':'')+'" data-staff-ticket="'+esc(x.id)+'"><span class="badge">'+esc(statLabel(x.status))+'</span> '+(x.priority==='urgent'?'SOS · ':'')+esc(new Date(x.created).toLocaleString())+'<h3>'+esc(x.topic||'Murojaat')+'</h3><p>'+esc(x.translated||x.original||'Ovozli xabar')+'</p></button>').join('')||'<div class="empty">Hozircha murojaat yo‘q.</div>'}
function staffDetail(){const x=staffItems.find(x=>x.id===staffActive),el=$('#staffDetail');if(!el||!x)return;el.innerHTML='<h2>Murojaat</h2><div class="field"><label>Asl xabar · '+esc(langs[x.language]||x.language)+'</label><div class="ticket">'+esc(x.original||'Ovozli xabar')+'</div>'+(x.audio_mime?remoteAudio('/api/staff/audio?id='+encodeURIComponent(x.id)):'')+'</div><div class="field"><label>O‘zbekcha tarjima</label><div class="translate-box">'+esc(x.translated||'Tarjima vaqtincha mavjud emas')+'</div></div><form id="staffReplyForm"><div class="field"><label for="staffReply">O‘zbek tilida javob</label><textarea id="staffReply" rows="5" maxlength="1000" required>'+esc(x.reply||'')+'</textarea></div><button class="btn full">Tarjima qilib javob yuborish</button><p id="staffReplyStatus" role="status"></p></form>'}
document.addEventListener('click',async e=>{
 const key=e.target.closest('[data-staff-ticket]')?.dataset.staffTicket;if(key){staffActive=key;staffList();staffDetail()}
 if(e.target.closest('#staffRefresh'))await staffRefresh();
 if(e.target.closest('#staffLogout')){try{await api('/api/staff/logout',{method:'POST',body:'{}'});staffAuthenticated=false;staffItems=[];staffActive='';staffRender()}catch{show('Chiqishda xato')}}
});
document.addEventListener('submit',async e=>{
 if(e.target.id==='staffForm'){e.preventDefault();const btn=e.target.querySelector('button');btn.disabled=true;try{await api('/api/staff/login',{method:'POST',body:JSON.stringify({username:$('#staffUser').value,password:$('#staffPass').value})});staffAuthenticated=true;staffRender();await staffRefresh()}catch(e){if($('#staffError'))$('#staffError').textContent=e.message==='Staff login not configured'?'Xodim paroli hali sozlanmagan.':'Login yoki parol noto‘g‘ri yoki urinishlar cheklangan.'}finally{btn.disabled=false}}
 if(e.target.id==='staffReplyForm'){e.preventDefault();const btn=e.target.querySelector('button');btn.disabled=true;try{const item=staffItems.find(m=>m.id===staffActive),reply=$('#staffReply').value;let translated='';const x=await api('/api/staff/reply',{method:'POST',body:JSON.stringify({id:staffActive,reply,translated,status:'answered'})});$('#staffReplyStatus').textContent=x.mode==='unavailable'?'Asl javob yuborildi. Tarjima vaqtincha mavjud emas.':'Javob yuborildi.';await staffRefresh()}catch{$('#staffReplyStatus').textContent='Javob yuborilmadi.'}finally{btn.disabled=false}}
});

const PRACTICE=[
 {"id":"rights","article":"УПК / JPK / CPC · 48","code":"CPC","source":"https://lex.uz/docs/111463","title":["Права задержанного","Ushlangan shaxs huquqlari","Rights of a detained suspect"],"context":["В учебной ситуации подозреваемый только что фактически задержан. Он хочет связаться с адвокатом и не желает давать показания.","O‘quv vaziyatida gumon qilinuvchi amalda ushlandi. U advokat bilan bog‘lanmoqchi va ko‘rsatma berishni istamaydi.","A fictional suspect has just been detained. They ask to contact a lawyer and decline to give a statement."],"rule":["Статья 48 УПК предусматривает право подозреваемого знать суть подозрения, связаться с адвокатом либо близким родственником, иметь защитника и отказаться от показаний.","JPK 48-moddasi gumon qilinuvchiga gumon mazmunini bilish, advokat yoki yaqin qarindosh bilan bog‘lanish, himoyachiga ega bo‘lish va ko‘rsatma berishdan bosh tortish huquqlarini beradi.","CPC Article 48 provides for notice of suspicion, contact with a lawyer or close relative, access to defence counsel and the right to decline testimony."],"questions":[["Почему меня задержали? Я должен отвечать на вопросы прямо сейчас?","Nega ushlandim? Hozir savollarga javob berishim shartmi?","Why am I being held? Must I answer questions now?"],["Я хочу позвонить адвокату. Это возможно?","Advokatimga qo‘ng‘iroq qilmoqchiman. Mumkinmi?","I want to contact my lawyer. Can I?"],["Если я откажусь давать показания, как вы поступите?","Ko‘rsatma berishdan bosh tortsam, nima qilasiz?","What will you do if I decline to give a statement?"]],"criteria":[{"label":["Суть подозрения","Gumon mazmuni","Notice of suspicion"],"terms":["подозрен","причин","gumon","sabab","suspicion","reason"]},{"label":["Связь с адвокатом","Advokat bilan aloqa","Contact a lawyer"],"terms":["адвокат","защитник","advokat","himoyachi","lawyer","counsel"]},{"label":["Право отказаться","Bosh tortish huquqi","Right to decline testimony"],"terms":["отказ","молч","bosh tort","sukut","decline","silent","refuse"]},{"label":["Указание статьи 48","48-moddani ko‘rsatish","Article 48"],"terms":["48"]}]},
 {"id":"language","article":"УПК / JPK / CPC · 20","code":"CPC","source":"https://lex.uz/docs/111463","title":["Право на переводчика","Tarjimon huquqi","Right to an interpreter"],"context":["Иностранный участник уголовного процесса не понимает язык, на котором оформляется документ, и просит помощи.","Jinoyat protsessining xorijiy ishtirokchisi hujjat tilini tushunmaydi va yordam so‘raydi.","A foreign participant in criminal proceedings cannot understand the language of a document and requests assistance."],"rule":["Статья 20 УПК гарантирует использование известного участнику языка и помощь переводчика в порядке, установленном законом; подлежащие вручению процессуальные документы переводятся на понятный язык.","JPK 20-moddasiga ko‘ra, protsess ishtirokchisi o‘zi biladigan tildan va qonunda belgilangan tartibda tarjimon yordamidan foydalanishi mumkin; topshiriladigan hujjatlar tushunarli tilga tarjima qilinadi.","CPC Article 20 protects participation in a language the person understands and access to an interpreter under the statutory procedure; documents to be served must be translated into an understood language."],"questions":[["Я не понимаю этот документ. Могу ли я говорить на английском?","Bu hujjatni tushunmadim. Ingliz tilida gapirsam bo‘ladimi?","I cannot understand this document. Can I speak English?"],["Мне нужен переводчик. Что вы сделаете?","Menga tarjimon kerak. Nima qilasiz?","I need an interpreter. What will you do?"],["Можно ли получить понятный мне перевод документа?","Hujjatning tushunarli tarjimasini olishim mumkinmi?","Can I have a translated copy I can understand?"]],"criteria":[{"label":["Понятный язык","Tushunarli til","Understood language"],"terms":["родн","понятн","язык","til","tushun","language","understand"]},{"label":["Помощь переводчика","Tarjimon yordami","Interpreter assistance"],"terms":["переводчик","tarjimon","interpreter"]},{"label":["Перевод документов","Hujjat tarjimasi","Translated documents"],"terms":["документ","tarjima","hujjat","document","translated"]},{"label":["Указание статьи 20","20-moddani ko‘rsatish","Article 20"],"terms":["20"]}]},
 {"id":"fraud","article":"УК / JK / CC · 168","code":"CC","source":"https://lex.uz/docs/111457","title":["Заявление о мошенничестве","Firibgarlik haqida ariza","Fraud report"],"context":["Гражданин перевёл деньги продавцу после заведомо ложных обещаний о товаре. Товар не получен; намерение продавца ещё предстоит установить.","Fuqaro sotuvchi tovar haqida bila turib yolg‘on va’da bergach pul o‘tkazgan. Tovar olinmagan; sotuvchining qasdi hali aniqlanishi kerak.","A citizen paid a seller after reportedly false promises about goods. The goods did not arrive; the seller's intent remains to be established."],"rule":["Статья 168 УК описывает получение чужого имущества или права на него посредством обмана либо злоупотребления доверием. Само неисполнение договора не доказывает состав преступления.","JK 168-moddasi aldash yoki ishonchni suiiste’mol qilish orqali o‘zganing mulkini yoki unga bo‘lgan huquqni egallashni nazarda tutadi. Shartnoma bajarilmagani o‘z-o‘zidan jinoyatni isbotlamaydi.","CC Article 168 concerns obtaining another's property or a right to it through deception or abuse of trust. A breach of contract alone does not prove fraud."],"questions":[["Я отправил деньги, а товара нет. Это автоматически преступление?","Pul yubordim, tovar kelmadi. Bu avtomatik jinoyatmi?","I sent money and got nothing. Is that automatically a crime?"],["Какие обстоятельства вы должны выяснить?","Qaysi holatlarni aniqlashingiz kerak?","What facts do you need to establish?"],["Какую норму следует проверить и почему?","Qaysi normani tekshirish kerak va nima uchun?","Which provision should be considered, and why?"]],"criteria":[{"label":["Обман или злоупотребление доверием","Aldash yoki ishonchni suiiste’mol qilish","Deception or abuse of trust"],"terms":["обман","довери","aldash","ishonch","deception","trust","fraud"]},{"label":["Приобретение чужого имущества","O‘zga mulkini egallash","Obtaining property"],"terms":["имуществ","деньг","mulk","pul","property","money"]},{"label":["Установление умысла и доказательств","Qasd va dalillar","Intent and evidence"],"terms":["умыс","доказ","qas","dalil","intent","evidence"]},{"label":["Указание статьи 168","168-modda","Article 168"],"terms":["168"]}]},
 {"id":"theft","article":"УК / JK / CC · 169","code":"CC","source":"https://lex.uz/docs/111457","title":["Пропавший телефон","Yo‘qolgan telefon","Missing phone"],"context":["Посетитель сообщил, что телефон исчез из его сумки. Свидетель говорит, что видел, как неизвестный незаметно взял его. Детали и стоимость ещё проверяются.","Tashrif buyuruvchi telefoni sumkasidan yo‘qolganini aytdi. Guvoh noma’lum shaxs uni yashirin olganini bildiradi. Tafsilotlar va qiymat tekshirilmoqda.","A visitor reports a phone missing from a bag. A witness says someone took it unnoticed. Details and value still need verification."],"rule":["Статья 169 УК касается скрытого изъятия чужого имущества. Для квалификации необходимо установить обстоятельства, стоимость, намерение и применимые положения законодательства; одна жалоба не доказывает вину.","JK 169-moddasi o‘zganing mulkini yashirin ravishda talon-toroj qilishga oid. Holatlar, qiymat, qasd va tegishli qonun normalari aniqlanadi; arizaning o‘zi aybni isbotlamaydi.","CC Article 169 concerns secretly taking another's property. Qualification requires establishing facts, value, intent and applicable law; a complaint alone does not prove guilt."],"questions":[["Мой телефон пропал. Что вам нужно узнать?","Telefonim yo‘qoldi. Nimani aniqlashingiz kerak?","My phone is missing. What do you need to know?"],["Говорят, его взяли незаметно. Какая статья может относиться к этому?","Uni yashirin olishgan deyishyapti. Qaysi modda tegishli bo‘lishi mumkin?","They say it was secretly taken. What article might apply?"],["Можно ли назвать человека виновным только по моему заявлению?","Faqat arizamga asoslanib kimnidir aybdor deyish mumkinmi?","Can a person be declared guilty based only on my report?"]],"criteria":[{"label":["Тайный характер","Yashirin harakat","Secret taking"],"terms":["тайн","скрыт","незамет","yashirin","secret","unnoticed"]},{"label":["Чужое имущество","O‘zganing mulki","Another's property"],"terms":["имуществ","телефон","mulk","telefon","property","phone"]},{"label":["Проверка фактов и доказательств","Fakt va dalillarni tekshirish","Verify facts and evidence"],"terms":["доказ","провер","стоим","dalil","tekshir","qiymat","evidence","verify","value"]},{"label":["Указание статьи 169","169-modda","Article 169"],"terms":["169"]}]},
 {"id":"order","article":"КоАО / MJtK / CAO · 183","code":"CAO","source":"https://lex.uz/docs/97661","title":["Конфликт в общественном месте","Jamoat joyidagi mojaro","Public disturbance"],"context":["В торговом центре посетитель намеренно громко оскорбляет окружающих и нарушает общественное спокойствие. Оружия и насилия в учебной ситуации нет.","Savdo markazidagi tashrif buyuruvchi ataylab boshqalarni baland ovozda haqorat qilib jamoat osoyishtaligini buzmoqda. O‘quv vaziyatida qurol va zo‘ravonlik yo‘q.","A shopping-centre visitor deliberately insults others loudly and disturbs public peace. No weapons or violence are involved in this fictional situation."],"rule":["Статья 183 КоАО регулирует мелкое хулиганство: намеренное нарушение норм общественного поведения, затрагивающее общественный порядок и спокойствие. Оценка зависит от действительных обстоятельств.","MJtK 183-moddasi mayda bezorilikka, ya’ni jamoat tartibi va osoyishtaligini buzadigan xulq-atvorga oid. Huquqiy baho haqiqiy holatlarga bog‘liq.","CAO Article 183 concerns petty hooliganism: deliberate misconduct disturbing public order and peace. Legal qualification depends on the facts."],"questions":[["Я просто громко спорю! Почему вы подошли?","Men shunchaki baland gapiryapman! Nega keldingiz?","I'm just arguing loudly! Why are you approaching?"],["Что именно нужно установить, чтобы дать правовую оценку?","Huquqiy baho berish uchun nimani aniqlash kerak?","What facts must be established for a legal assessment?"],["Вы уже решили, что я виноват?","Meni aybdor deb bo‘ldingizmi?","Have you already decided I'm guilty?"]],"criteria":[{"label":["Общественный порядок","Jamoat tartibi","Public order"],"terms":["поряд","спокой","tartib","osoyishta","public order","peace"]},{"label":["Умышленное оскорбительное поведение","Qasddan haqoratli xulq","Deliberate insulting behaviour"],"terms":["умыш","оскорб","бран","ataylab","haqorat","deliberate","insult"]},{"label":["Установление обстоятельств без предрешения","Holatlarni xolis tekshirish","Impartial fact finding"],"terms":["обстоятель","доказ","провер","holat","dalil","tekshir","facts","evidence","verify"]},{"label":["Указание статьи 183","183-modda","Article 183"],"terms":["183"]}]}
]
;
const vpL=()=>({ru:0,uz:1,en:2})[lang]??2;
const vpText=a=>a[vpL()];
const vpLocale=()=>({ru:'ru-RU',uz:'uz-Latn-UZ',en:'en-US'})[lang];
const vpCode=code=>({CPC:t('УПК','JPK','CPC'),CC:t('УК','JK','CC'),CAO:t('КоАО','MJtK','CAO')})[code]||code;
const vpArticle=s=>vpCode(s.code)+' · '+s.article.split('·').pop().trim();
const vpMessage=m=>m.translations?vpText(m.translations):m.text;
const vpRubricComment=()=>t('Совпадение по ключевым словам; правильность смысла автоматически не подтверждена.','Kalit so‘z bo‘yicha tekshirildi; mazmun to‘g‘riligi avtomatik tasdiqlanmagan.','Keyword matching only; the correctness of the meaning has not been confirmed.');

const vpRoles=[
 ['calm','◉',['Спокойный','Xotirjam','Calm'],['Сотрудничает и задаёт вопросы','Hamkorlik qiladi va savol beradi','Cooperative and curious']],
 ['brave','◆',['Смелый','Jasur','Bold'],['Уверенно защищает права','Huquqlarini dadil himoya qiladi','Confidently asserts rights']],
 ['funny','✳',['Весёлый','Quvnoq','Playful'],['Шутит, но ждёт точного ответа','Hazillashadi, aniq javob kutadi','Jokes but expects clarity']],
 ['angry','⚡',['Злой','Jahldor','Angry'],['Недоволен, требует объяснений','Norozilik bildiradi, izoh talab qiladi','Upset and demanding']],
 ['anxious','◎',['Тревожный','Xavotirli','Anxious'],['Нуждается в спокойном объяснении','Xotirjam izohga muhtoj','Needs reassurance']]
];
let vpTab='dialogue',vpScenario=PRACTICE[0].id,vpRole='calm',vpMessages=[],vpResult=null,vpActive=false,vpBusy=false,vpDraft='',vpGeneration=0,vpAvailable=null,vpHistory=null,vpVoice=null,vpSpeaking=false,vpAuto=true,vpConsent=false,vpMode='rubric';
function vpScenarioData(){return PRACTICE.find(s=>s.id===vpScenario)||PRACTICE[0]}
function vpStop(){try{vpVoice?.abort()}catch{}vpVoice=null;try{speechSynthesis.cancel()}catch{}vpSpeaking=false}
function vpReset(){if(typeof rtClose==='function')rtClose();vpGeneration++;vpStop();vpMessages=[];vpResult=null;vpActive=false;vpBusy=false;vpDraft='';vpMode='rubric'}
function vpSpeak(message,messageLang=lang){if(!message||!vpAuto||!('speechSynthesis'in window))return;vpStop();let u=new SpeechSynthesisUtterance(message);u.lang={en:'en-US',ru:'ru-RU',uz:'uz-UZ'}[messageLang];u.rate=vpRole==='angry'?1.07:vpRole==='anxious'?.88:1;u.pitch=vpRole==='funny'?1.15:1;vpSpeaking=true;u.onend=()=>{vpSpeaking=false;if($('#vpVoiceStatus'))$('#vpVoiceStatus').textContent=''};u.onerror=()=>{vpSpeaking=false};speechSynthesis.speak(u)}
function vpRefresh(){if(view==='practice'&&$('#vpBody')){$('#vpBody').innerHTML=vpBody();document.querySelectorAll('.vp-tabs [data-vp-tab]').forEach(b=>{b.classList.toggle('active',b.dataset.vpTab===vpTab);b.setAttribute('aria-pressed',String(b.dataset.vpTab===vpTab))})}}
async function vpLoad(){
 try{const r=await api('/api/practice/status');vpAvailable=r.ai;rtAvailable=r.live===true}catch{vpAvailable=false;rtAvailable=false}
 try{vpHistory=(await api('/api/practice/history')).items}catch{vpHistory=[]}
 vpRefresh()
}
function vpHistoryBody(){
 if(vpHistory===null)return '<p>'+t('Загрузка…','Yuklanmoqda…','Loading…')+'</p>';
 const rows=vpHistory,ai=rows.filter(x=>x.mode==='ai'),avg=rows.length?Math.round(rows.reduce((a,x)=>a+x.score,0)/rows.length):0;
 return '<div class="vp-stats"><article><small>'+t('Попытки','Urinishlar','Attempts')+'</small><strong>'+rows.length+'</strong></article><article><small>'+t('Средний балл','O‘rtacha ball','Average')+'</small><strong>'+avg+'<sup>/100</sup></strong></article><article><small>'+t('AI-оценки','AI baholari','AI assessments')+'</small><strong>'+ai.length+'</strong></article></div><section class="card vp-history"><h2>'+t('История практики','Amaliyot tarixi','Practice history')+'</h2>'+(rows.length?rows.map(x=>'<div class="vp-history-row"><span><b>'+esc(vpText((PRACTICE.find(s=>s.id===x.scenario)||PRACTICE[0]).title))+'</b><small>'+new Date(x.created).toLocaleDateString(vpLocale())+' · '+(x.kind==='case'?t('Казус','Kazus','Case'):t('Диалог','Muloqot','Dialogue'))+' · '+(x.mode==='ai'?'AI':t('Ключевые слова','Kalit so‘z','Keyword rubric'))+'</small></span><div class="vp-minibar"><i style="width:'+x.score+'%"></i></div><b>'+x.score+'/100</b></div>').join(''):'<p class="empty">'+t('Завершите первую практику, чтобы увидеть статистику.','Statistikani ko‘rish uchun birinchi amaliyotni yakunlang.','Complete your first practice to see statistics.')+'</p>')+'</section>'
}
function vpResultBody(){const r=vpResult,s=vpScenarioData();
 return '<section class="card vp-result"><div class="vp-result-top"><div><span class="badge blue">'+(r.mode==='ai'?t('Учебная AI-оценка','O‘quv AI bahosi','Formative AI grade'):t('Предварительная проверка','Dastlabki tekshiruv','Preliminary rubric'))+'</span><h2>'+t('Результат практики','Amaliyot natijasi','Practice result')+'</h2><p>'+t('Не является официальным заключением или аттестацией.','Rasmiy xulosa yoki attestatsiya emas.','Not an official assessment or legal opinion.')+'</p></div><div class="vp-ring" style="--score:'+r.score+'%"><span>'+r.score+'<small>/100</small></span></div></div>'+(r.mode==='ai'&&r.lang&&r.lang!==lang?'<p class="tiny">'+t('Комментарий AI сохранён на языке оценки.','AI izohi baholash tilida saqlangan.','AI feedback is preserved in the assessment language.')+'</p>':'')+(r.mode!=='ai'?'<div class="notice">'+t('Проверка совпадений по ключевым словам не оценивает правильность аргументации. Обсудите ответ с преподавателем.','Kalit so‘zlar tekshiruvi dalillarning to‘g‘riligini baholamaydi. O‘qituvchi bilan muhokama qiling.','Keyword matching cannot assess the correctness of reasoning. Review with an instructor.')+'</div>':'')+r.criteria.map((c,i)=>'<div class="vp-criterion"><div><b>'+esc(vpText(s.criteria[i].label))+'</b><strong>'+c.points+'/25</strong></div><div class="vp-minibar"><i style="width:'+(c.points*4)+'%"></i></div><p>'+esc(r.mode==='rubric'?vpRubricComment():c.comment)+'</p></div>').join('')+'<div class="vp-law"><span class="badge">'+esc(vpArticle(s))+'</span><h3>'+t('Разбор правовой нормы','Huquqiy norma tahlili','Legal reference')+'</h3><p>'+esc(vpText(s.rule))+'</p><a href="'+esc(r.source)+'" target="_blank" rel="noopener noreferrer">LexUZ ↗</a></div><div class="actions"><button class="btn" data-vp="reset">'+t('Новая практика','Yangi amaliyot','New practice')+'</button><button class="btn outline" data-vp-tab="history">'+t('Статистика','Statistika','Statistics')+'</button></div></section>'
}
function vpBody(){
 if(vpTab==='history')return vpHistoryBody();
 if(vpResult)return vpResultBody();
 if(rtPhase!=='idle')return rtPanel();
 const s=vpScenarioData(),role=vpRoles.find(r=>r[0]===vpRole);
 if(!vpActive)return '<div class="vp-config"><section class="card"><h2>'+t('Выберите ситуацию','Vaziyatni tanlang','Choose a scenario')+'</h2><div class="vp-situations">'+PRACTICE.map(x=>'<button class="vp-choice '+(x.id===vpScenario?'selected':'')+'" data-vp-scenario="'+x.id+'"><span class="vp-code">' +esc(vpCode(x.code))+'</span><span><b>'+esc(vpText(x.title))+'</b><small>'+esc(vpText(x.context))+'</small></span><span class="vp-check">'+(x.id===vpScenario?'✓':'○')+'</span></button>').join('')+'</div></section><section class="card"><h2>'+(vpTab==='dialogue'?t('Характер собеседника','Suhbatdosh xarakteri','Persona'):t('Решение казуса','Kazus yechimi','Case analysis'))+'</h2>'+(vpTab==='dialogue'?'<div class="vp-personas">'+vpRoles.map(r=>'<button class="vp-persona '+(r[0]===vpRole?'selected':'')+'" data-vp-role="'+r[0]+'"><i>'+r[1]+'</i><span><b>'+vpText(r[2])+'</b><small>'+vpText(r[3])+'</small></span></button>').join('')+'</div>':'<p>'+t('Сформулируйте квалификацию, обоснуйте её фактами и назовите применимые нормы. Пример ответа и ссылка LexUZ появятся после проверки.','Huquqiy malakalashni yozing, faktlar bilan asoslang va tegishli normalarni ko‘rsating. Javob namunasi va LexUZ havolasi tekshiruvdan so‘ng chiqadi.','State a possible legal qualification, support it with facts and cite the applicable law. The legal reference appears after assessment.')+'</p>')+'<div class="vp-mode"><b>'+(vpAvailable===null?t('Проверка доступности AI…','AI tekshirilmoqda…','Checking AI…'):vpAvailable?t('AI доступен','AI mavjud','AI available'):t('Сценарный режим','Ssenariy rejimi','Scripted mode'))+'</b><p>'+ (vpAvailable?t('При согласии текст учебного разговора отправляется Google (на бесплатном тарифе данные могут использоваться для улучшения сервисов). Не вводите реальные имена, номера дел или конфиденциальные сведения.','Rozilik bilan mashq matni Google ga yuboriladi (bepul tarifda xizmatlarni yaxshilash uchun ishlatilishi mumkin). Haqiqiy ism, ish raqami yoki maxfiy ma’lumot kiritmang.','With consent, practice text is sent to Google (free-tier data may be used to improve services). Do not enter real names, case numbers or confidential information.'):t('Свободный AI-диалог требует подключения модели. Сейчас работает сценарная практика и предварительная проверка.','Erkin AI muloqoti uchun model ulanishi kerak. Hozir ssenariy va dastlabki tekshiruv ishlaydi.','Open AI conversation requires a model connection. Scripted practice and preliminary checking are available now.'))+'</p>'+(vpAvailable?'<label class="vp-toggle"><input type="checkbox" id="vpConsent" '+(vpConsent?'checked':'')+'> '+t('Согласен на AI-обработку учебного текста','O‘quv matnini AI qayta ishlashiga roziman','I consent to AI processing of practice text')+'</label>':'')+'</div><button class="btn full vp-start" data-vp="start">'+t('Начать практику','Amaliyotni boshlash','Start practice')+'</button>'+(vpTab==='dialogue'?rtConfig():'')+'</section></div>';
 const isCase=vpTab==='case';
 return '<div class="vp-active"><aside class="card vp-brief"><span class="badge blue">'+(isCase?t('Казус','Kazus','Case'):vpText(role[2]))+'</span><h2>'+esc(vpText(s.title))+'</h2><p>'+esc(vpText(s.context))+'</p><div class="vp-mode"><b>'+(vpMode==='ai'?'AI':t('Сценарная практика','Ssenariy mashqi','Scripted practice'))+'</b><p>'+t('Вымышленная ситуация. Не используйте сведения реальных дел.','Xayoliy vaziyat. Haqiqiy ishlar ma’lumotlarini ishlatmang.','Fictional exercise. Do not enter real case information.')+'</p></div><button class="btn outline full" data-vp="reset" '+(vpBusy?'disabled':'')+'>'+t('Выйти из тренировки','Mashqni tark etish','Leave practice')+'</button></aside><section class="card vp-conversation"><div class="vp-chat-head"><div class="vp-avatar">'+role[1]+'</div><div><h2>'+(isCase?t('Ваше решение','Sizning yechimingiz','Your solution'):t('Виртуальный собеседник','Virtual suhbatdosh','Virtual counterpart'))+'</h2><small id="vpVoiceStatus" aria-live="polite">'+(vpSpeaking?t('Говорит…','Gapirmoqda…','Speaking…'):'')+'</small></div><label class="vp-toggle"><input type="checkbox" id="vpAuto" '+(vpAuto?'checked':'')+'> '+t('Озвучивать','Ovozli javob','Read aloud')+'</label></div>'+(isCase?'<div class="vp-case-instruction">'+t('Объясните, какая норма применима, какие признаки нужно доказать и что должен сделать сотрудник.','Qaysi norma qo‘llanishini, qanday belgilar isbotlanishini va xodim nima qilishi kerakligini tushuntiring.','Explain which provision applies, which elements need proof, and what the officer should do.')+'</div>':'<div class="vp-thread" id="vpThread" aria-live="polite">'+vpMessages.map(m=>'<div class="vp-message '+m.role+'"><small>'+(m.role==='user'?t('Вы','Siz','You'):t('Собеседник','Suhbatdosh','Counterpart'))+'</small><p>'+esc(vpMessage(m))+'</p>'+(m.role==='assistant'?'<button class="chip" data-vp-say="'+vpMessages.indexOf(m)+'">▶ '+t('Слушать','Tinglash','Listen')+'</button>':'')+'</div>').join('')+(vpBusy?'<p class="tiny">'+t('Обработка…','Qayta ishlanmoqda…','Processing…')+'</p>':'')+'</div>')+'<div class="field vp-composer"><label for="vpInput">'+t('Ваш ответ','Javobingiz','Your response')+'</label><textarea id="vpInput" maxlength="1800" rows="'+(isCase?7:3)+'" placeholder="'+t('Говорите или напишите…','Gapiring yoki yozing…','Speak or type…')+'" '+(vpBusy?'disabled':'')+'>'+esc(vpDraft)+'</textarea><div class="actions"><button class="btn outline" data-vp="mic" '+(vpBusy?'disabled':'')+'>◉ '+t('Микрофон','Mikrofon','Microphone')+'</button>'+(!isCase?'<button class="btn" data-vp="send" '+(vpBusy?'disabled':'')+'>'+t('Ответить','Javob berish','Send answer')+'</button>':'')+'<button class="btn '+(isCase?'':'dark-outline')+'" data-vp="finish" '+(vpBusy?'disabled':'')+'>'+t('Получить оценку','Baho olish','Get assessment')+'</button></div><p class="tiny">'+t('Распознавание и озвучивание зависят от браузера и установленных голосов.','Ovozni tanish va o‘qish brauzer hamda mavjud ovozlarga bog‘liq.','Speech recognition and playback depend on browser support and installed voices.')+'</p></div></section></div>'
}
function practicePage(){return '<main class="wrap vp-page"><section class="vp-hero"><div><span class="pill">'+t('TILPASS · ПРОФЕССИОНАЛЬНЫЙ ТРЕНАЖЁР','TILPASS · KASBIY TRENAJYOR','TILPASS · PROFESSIONAL PRACTICE')+'</span><h1>'+t('Виртуальная практика','Virtual amaliyot','Virtual practice')+'</h1><p>'+t('Отрабатывайте профессиональную коммуникацию и применение права в безопасной симуляции.','Kasbiy muloqot va huquqni qo‘llashni xavfsiz simulyatsiyada mashq qiling.','Train professional communication and legal reasoning in a safe simulation.')+'</p></div><div class="vp-hero-mark" aria-hidden="true"><span>§</span><i></i><i></i><i></i></div></section><div class="vp-tabs">'+[['dialogue',t('Голосовая практика','Ovozli amaliyot','Voice practice')],['case',t('Казус','Kazus','Legal cases')],['history',t('Статистика','Statistika','Statistics')]].map(x=>'<button class="'+(vpTab===x[0]?'active':'')+'" aria-pressed="'+String(vpTab===x[0])+'" data-vp-tab="'+x[0]+'">'+x[1]+'</button>').join('')+'</div><div id="vpBody">'+vpBody()+'</div><p class="vp-disclaimer">'+t('Учебные сценарии на основе законодательства Узбекистана. Проверяйте действующую редакцию в LexUZ. Не используйте результаты для реальных решений или официальной аттестации.','O‘zbekiston qonunchiligi asosidagi o‘quv vaziyatlar. Amaldagi tahrirni LexUZ orqali tekshiring. Natijalar rasmiy qaror yoki attestatsiya uchun emas.','Training scenarios based on Uzbekistan law. Check the current text on LexUZ. Results are not for real decisions or official certification.')+'</p></main>'}
function vpMicrophone(){
 const R=window.SpeechRecognition||window.webkitSpeechRecognition;
 if(!R)return show(t('Нет голосового ввода в этом браузере. Используйте текст.','Bu brauzer ovozli kiritishni qo‘llamaydi. Matn yozing.','Speech input is unavailable in this browser. Please type.'));
 vpStop();const g=vpGeneration;let rec=new R();vpVoice=rec;rec.lang={ru:'ru-RU',uz:'uz-UZ',en:'en-US'}[lang];rec.interimResults=false;rec.maxAlternatives=1;rec.onstart=()=>{if($('#vpVoiceStatus'))$('#vpVoiceStatus').textContent=t('Слушаю…','Tinglayapman…','Listening…')};rec.onresult=e=>{if(g!==vpGeneration||view!=='practice')return;vpDraft=(vpDraft+' '+Array.from(e.results).map(x=>x[0].transcript).join(' ')).trim().slice(0,1800);if($('#vpInput'))$('#vpInput').value=vpDraft};rec.onerror=()=>{show(t('Не удалось распознать голос. Проверьте доступ к микрофону.','Ovozni tanib bo‘lmadi. Mikrofon ruxsatini tekshiring.','Speech recognition failed. Check microphone permission.'))};rec.onend=()=>{if(vpVoice===rec)vpVoice=null;if($('#vpVoiceStatus'))$('#vpVoiceStatus').textContent=''};try{rec.start()}catch{show(t('Не удалось включить микрофон','Mikrofon ishga tushmadi','Could not start microphone'))}
}
async function vpSend(finish){
 if(vpBusy)return;const draft=vpDraft.trim();if(!finish&&!draft)return show(t('Введите ответ','Javob kiriting','Enter an answer'));if(draft)vpMessages.push({role:'user',text:draft});vpDraft='';
 if(!vpMessages.some(m=>m.role==='user'))return show(t('Введите ответ','Javob kiriting','Enter an answer'));
 const g=vpGeneration,requestLang=lang;vpBusy=true;vpStop();vpRefresh();
 try{
  const r=await api('/api/practice/'+(finish?'assess':'turn'),{method:'POST',body:JSON.stringify({scenario:vpScenario,personality:vpRole,lang,kind:vpTab,transcript:vpMessages,consent:vpConsent,mode:vpMode})});
  if(g!==vpGeneration)return;
  if(finish){vpResult={...r,lang:requestLang};vpHistory=null;vpLoad()}else{const m={role:'assistant',text:r.text,lang:requestLang,translations:r.translations};vpMessages.push(m);vpMode=r.mode;vpSpeak(vpMessage(m),m.translations?lang:m.lang)}
 }catch(e){show(t('Не удалось завершить запрос. Повторите.','So‘rov bajarilmadi. Qayta urinib ko‘ring.','Could not complete request. Retry.'))}finally{if(g===vpGeneration){vpBusy=false;vpRefresh();if($('#vpThread'))$('#vpThread').scrollTop=$('#vpThread').scrollHeight}}
}
document.addEventListener('input',e=>{if(e.target.id==='vpInput')vpDraft=e.target.value});
document.addEventListener('change',e=>{if(e.target.id==='vpConsent')vpConsent=e.target.checked;if(e.target.id==='vpAuto'){vpAuto=e.target.checked;if(!vpAuto)vpStop()}});
document.addEventListener('click',e=>{
 if(view!=='practice'||!isRegistered())return;const b=e.target.closest('button');if(!b)return;
 if(b.dataset.vpTab){if(vpBusy)return;vpReset();vpTab=b.dataset.vpTab;vpRefresh();if(vpTab==='history')vpLoad();return}
 if(b.dataset.vpScenario){vpScenario=b.dataset.vpScenario;vpRefresh();return}
 if(b.dataset.vpRole){vpRole=b.dataset.vpRole;vpRefresh();return}
 if(b.dataset.vpSay!==undefined){const auto=vpAuto;vpAuto=true;const m=vpMessages[+b.dataset.vpSay];if(m)vpSpeak(vpMessage(m),m.translations?lang:m.lang||lang);vpAuto=auto;return}
 switch(b.dataset.vp){
 case 'start':vpReset();vpActive=true;vpMode=vpAvailable&&vpConsent?'ai':'rubric';if(vpTab==='dialogue'){const opening=vpText(vpScenarioData().questions[0]);vpMessages=[{role:'assistant',text:opening,lang,translations:vpScenarioData().questions[0]}];vpSpeak(opening)}vpRefresh();break;
 case 'reset':vpReset();vpRefresh();break;
 case 'mic':vpMicrophone();break;
 case 'send':vpSend(vpMessages.filter(m=>m.role==='user').length>=8);break;
 case 'finish':vpSend(true);break;
 }
});

// Live voice is separate from the browser's legacy speech synthesis.
let rtPhase='idle',rtVoice='Fola',rtAvailable=false,rtDc=null,rtFinishTimer=null,rtConsent=false,rtPc=null,rtStream=null,rtAudio=null,rtId=null,rtTimer=null,rtDeadline=0,rtEpoch=0,rtMute=false,rtLines=new Map(),rtError='',rtPending=false,rtLang='en';
const rtLabel=()=>({connecting:t('Подключение…','Ulanmoqda…','Connecting…'),listening:t('Слушаю вас','Sizni tinglayapman','Listening'),speaking:t('Собеседник говорит','Suhbatdosh gapirmoqda','Counterpart speaking'),thinking:t('Обдумывает ответ','Javob o‘ylamoqda','Thinking'),ending:t('Завершаем…','Yakunlanmoqda…','Finishing…'),ended:t('Сеанс завершён','Seans tugadi','Session ended'),error:t('Не удалось подключиться','Ulanib bo‘lmadi','Connection failed')})[rtPhase]||'';
function rtConfig(){return '<div class="rt-config"><h3>'+t('Живой разговор с AI','AI bilan jonli suhbat','Live AI conversation')+'</h3><p>'+t('Двусторонний звук, естественный темп и возможность перебить собеседника. До 3 минут, 2 успешных подключения в сутки (до 5 попыток) при наличии общей квоты.','Ikki tomonlama ovoz, tabiiy nutq va suhbatdoshni to‘xtatish. Umumiy kvota doirasida kuniga 2 muvaffaqiyatli ulanish (5 urinishgacha), 3 daqiqagacha.','Two-way audio, natural pacing and interruptions. Up to 3 minutes, 2 successful connections per day (up to 5 attempts) subject to shared quota.')+'</p><label class="field">'+t('Голос AI','AI ovozi','AI voice')+'<select id="rtVoice"><option value="Fola">Fola · Gemini</option></select></label><label class="vp-toggle"><input type="checkbox" id="rtConsent" '+(rtConsent?'checked':'')+'> '+t('Согласен на передачу учебного звука и расшифровки в Google. На бесплатном тарифе данные могут использоваться для улучшения сервисов. Без реальных персональных данных.','O‘quv ovozi va transkriptni Google ga yuborishga roziman. Bepul tarifda ma’lumotlar xizmatlarni yaxshilash uchun ishlatilishi mumkin. Haqiqiy shaxsiy ma’lumotlarsiz.','I consent to sending practice audio and transcripts to Google. Free-tier data may be used to improve services. No real personal data.')+'</label><button class="btn full rt-start" data-rt="start" '+(!rtAvailable?'disabled':'')+'>'+t('Начать живой разговор','Jonli suhbatni boshlash','Start live conversation')+'</button></div>'}
function rtPanel(){
 const s=vpScenarioData(),role=vpRoles.find(r=>r[0]===vpRole),ended=['ended','error'].includes(rtPhase);
 return '<div class="vp-active"><aside class="card vp-brief"><span class="badge blue">'+vpText(role[2])+'</span><h2>'+esc(vpText(s.title))+'</h2><p>'+esc(vpText(s.context))+'</p><p class="tiny">'+t('Симуляция. Не сообщайте конфиденциальные данные.','Simulyatsiya. Maxfiy ma’lumotlarni aytmang.','Simulation. Do not disclose confidential information.')+'</p></aside><section class="card rt-session"><div class="rt-top"><span class="badge blue">Gemini Live 1</span><span id="rtClock">03:00</span></div><div id="rtOrb" class="rt-orb '+rtPhase+'"><span>◉</span><i></i><i></i><i></i></div><h2 id="rtStatus" aria-live="polite">'+rtLabel()+'</h2><p class="rt-desc">'+t('Поздоровайтесь, затем говорите свободно. Можно перебивать.','Salomlashing, keyin erkin gapiring. Gapni bo‘lish mumkin.','Say hello, then speak freely. You can interrupt.')+'</p><div id="rtError" class="tiny" role="status">'+esc(rtError)+'</div><div class="actions rt-actions">'+(!ended?'<button class="btn outline" data-rt="mute" id="rtMute">'+t('Выключить микрофон','Mikrofonni o‘chirish','Mute microphone')+'</button><button class="btn outline" data-rt="stop">'+t('Завершить разговор','Suhbatni tugatish','End conversation')+'</button>':(rtPhase==='error'?'<button class="btn" data-rt="retry">'+t('Повторить подключение','Qayta ulanish','Retry connection')+'</button>':'')+'<button class="btn" data-rt="grade" '+(vpBusy?'disabled':'')+'>'+t('Получить оценку','Baho olish','Get assessment')+'</button><button class="btn outline" data-rt="fallback">'+t('Текстовая практика','Matnli amaliyot','Text practice')+'</button><button class="btn outline" data-vp="reset">'+t('Назад','Orqaga','Back')+'</button>')+'</div><details class="rt-transcript" open><summary>'+t('Расшифровка разговора','Suhbat transkripti','Conversation transcript')+'</summary><div id="rtThread" class="vp-thread" aria-live="polite">'+rtTranscriptHTML()+'</div></details><p class="tiny">'+t('Расшифровка может содержать ошибки. Перед оценкой можно дополнить ответ в текстовом режиме.','Transkriptda xatolar bo‘lishi mumkin. Baholashdan oldin matnli rejimda javobni to‘ldirish mumkin.','Transcription may contain errors. You can supplement your answer in text mode before assessment.')+'</p></section></div>'
}
function rtTranscriptHTML(){return vpMessages.map(m=>'<div class="vp-message '+m.role+'"><small>'+(m.role==='user'?t('Вы','Siz','You'):t('Собеседник','Suhbatdosh','Counterpart'))+'</small><p>'+esc(m.text)+'</p></div>').join('')||'<p class="tiny">'+t('Здесь появится разговор.','Suhbat shu yerda ko‘rinadi.','Your conversation will appear here.')+'</p>'}
function rtPaint(){let x=$('#rtStatus');if(x)x.textContent=rtLabel();x=$('#rtOrb');if(x)x.className='rt-orb '+rtPhase;x=$('#rtClock');if(x){let n=rtDeadline?Math.max(0,Math.ceil((rtDeadline-Date.now())/1000)):180;x.textContent=String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0')}x=$('#rtThread');if(x){x.innerHTML=rtTranscriptHTML();x.scrollTop=x.scrollHeight}x=$('#rtError');if(x)x.textContent=rtError}
function rtRecord(role,text){if(!text?.trim())return;vpMessages.push({role,text:String(text).slice(0,1800),lang:rtLang});if(vpMessages.length>20)vpMessages.splice(0,vpMessages.length-20);rtPaint()}
function rtEvent(e){const k=e.transcript_id,ending=rtPhase==='ending';switch(e.event_type){
 case 'interaction.connected':if(!ending){rtPhase='listening';rtPending=false;rtPaint()}break;
 case 'output.transcript.start':rtLines.set(k,{role:e.source==='user'?'user':'assistant',parts:[]});if(!ending){rtPhase=e.source==='user'?'listening':'speaking';rtPaint()}break;
 case 'output.transcript.delta':if(typeof e.text==='string'&&rtLines.has(k)){const item=rtLines.get(k);if(e.transcription_type==='interim')item.interim=e.text;else item.parts.push(e.text)}break;
 case 'output.transcript.stop':{const item=rtLines.get(k);if(item){rtLines.delete(k);rtRecord(item.role,(item.parts.join('')||item.interim||''))}break}
 case 'interaction.status_update':if(!ending){if(e.status==='idle')rtPhase='listening';else if(e.status==='in_progress'&&rtPhase!=='speaking')rtPhase='thinking';rtPaint()}if(e.status==='failed')rtFail();break;
 case 'output.interrupted':if(!ending){rtPhase='listening';rtPaint()}break;
 case 'interaction.completed':case 'interaction.cancelled':rtEndNow();break;
 case 'error':rtFail();break;
 }}
function rtRemoteEnd(id){if(!id)return;api('/api/practice/realtime/end',{method:'POST',body:JSON.stringify({id}),keepalive:true}).catch(()=>{})}
function rtClose(next='idle'){rtEpoch++;clearInterval(rtTimer);clearTimeout(rtFinishTimer);rtTimer=null;rtFinishTimer=null;rtPending=false;const id=rtId;rtId=null;rtRemoteEnd(id);try{if(rtDc?.readyState==='open')rtDc.send(JSON.stringify({event_type:'interaction.cancel'}))}catch{}rtDc=null;try{rtPc?.close()}catch{}rtPc=null;rtStream?.getTracks().forEach(x=>x.stop());rtStream=null;if(rtAudio){rtAudio.pause();rtAudio.srcObject=null;rtAudio.remove()}rtAudio=null;rtPhase=next;rtMute=false}
function rtEndNow(){rtDc=null;for(const item of rtLines.values())rtRecord(item.role,(item.parts.join('')||item.interim||''));rtLines.clear();rtClose('ended');vpRefresh();rtPaint()}
function rtFinish(){if(rtPhase==='ending')return;rtStream?.getTracks().forEach(x=>x.stop());rtPhase='ending';rtPaint();try{if(rtDc?.readyState==='open'){rtDc.send(JSON.stringify({event_type:'interaction.complete'}));rtFinishTimer=setTimeout(()=>rtEndNow(),2000);return}}catch{}rtEndNow()}
function rtFail(e){
 const m=e?.message;
 const err={
 'TILPASS retry limit':t('Слишком много попыток. Подождите 15 минут.','Urinishlar ko‘p. 15 daqiqa kuting.','Too many retries. Wait 15 minutes.'),
 'TILPASS active session':t('Предыдущий сеанс ещё активен. Подождите до 4 минут.','Oldingi seans faol. 4 daqiqagacha kuting.','Previous session is still active. Wait up to four minutes.'),
 'TILPASS daily session limit':t('Два успешных подключения на сегодня использованы.','Bugungi ikki muvaffaqiyatli ulanish ishlatildi.','Two successful connections used today.'),
 'TILPASS daily attempt limit':t('Пять попыток на сегодня использованы.','Bugungi besh urinish ishlatildi.','Five attempts used today.'),
 'TILPASS shared daily limit':t('Общая дневная квота TILPASS исчерпана.','TILPASS kunlik kvotasi tugadi.','Shared TILPASS daily quota reached.'),
 'TILPASS minute limit':t('Слишком много запусков на платформе. Повторите через минуту.','Platformada urinishlar ko‘p. Bir daqiqadan so‘ng takrorlang.','Too many site starts. Retry in a minute.'),
 'Gemini provider quota':t('Google Gemini отклонил подключение (429). Проверьте Rate Limit в AI Studio.','Google Gemini ulanishni rad etdi (429). AI Studio Rate Limit ni tekshiring.','Google Gemini rejected the connection (429). Check AI Studio Rate Limit.'),
 'Gemini rejected session configuration':t('Google отклонил параметры голосового сеанса (400).','Google ovozli seans parametrlarini rad etdi (400).','Google rejected voice session configuration (400).'),
 'Gemini access denied':t('Нет доступа к голосовой модели Google.','Google ovozli modeliga ruxsat yo‘q.','Google voice model access denied.'),
 'Gemini connection failed':t('Сервер Gemini недоступен. Повторите позже.','Gemini serveri mavjud emas. Keyin takrorlang.','Gemini server unavailable. Retry later.')
 }[m];
 rtError=err||(e?.name==='NotAllowedError'?t('Разрешите использование микрофона в браузере.','Brauzerda mikrofon ruxsatini bering.','Allow microphone access in your browser.'):t('Проверьте микрофон и интернет. Текстовая практика доступна.','Mikrofon va internetni tekshiring. Matnli mashq mavjud.','Check microphone and Internet. Text practice remains available.'));
 rtClose('error');vpRefresh();rtPaint()
}
async function rtStart(){
 if(rtPending||rtPhase!=='idle'||!rtAvailable)return;
 if(!rtConsent)return show(t('Подтвердите согласие на обработку звука','Ovozga ishlov berish roziligini tasdiqlang','Confirm audio processing consent'));
 if(!navigator.mediaDevices?.getUserMedia||!window.RTCPeerConnection)return show(t('Откройте сайт в Chrome, Edge или Safari с HTTPS.','Saytni HTTPS orqali Chrome, Edge yoki Safari da oching.','Open the HTTPS site in Chrome, Edge or Safari.'));
 vpReset();vpActive=true;vpConsent=true;vpMode='ai';rtLines.clear();rtError='';rtLang=lang;rtDeadline=0;rtPhase='connecting';rtPending=true;let g=++rtEpoch;vpRefresh();
 try{
  const media=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:false});if(g!==rtEpoch){media.getTracks().forEach(x=>x.stop());return}rtStream=media;
  const pc=new RTCPeerConnection({iceServers:[{urls:'stun:stun.l.google.com:19302'}]});rtPc=pc;const player=document.createElement('audio');player.autoplay=true;player.playsInline=true;player.hidden=true;document.body.append(player);rtAudio=player;
  pc.ontrack=e=>{if(g===rtEpoch){player.srcObject=e.streams[0]||new MediaStream([e.track]);player.play().catch(()=>{rtError=t('Нажмите на экран для воспроизведения.','Ovozni eshitish uchun ekranga bosing.','Tap the screen to enable playback.');rtPaint();document.addEventListener('click',()=>player.play().catch(()=>{}),{once:true})})}};
  for(const track of media.getAudioTracks())pc.addTrack(track,media);
  const dc=pc.createDataChannel('events');rtDc=dc;dc.onmessage=e=>{if(g!==rtEpoch)return;try{rtEvent(JSON.parse(e.data))}catch{}};dc.onopen=()=>{if(g!==rtEpoch)return;rtPhase='listening';rtPending=false;rtPaint()};
  dc.onclose=()=>{if(g===rtEpoch)rtEndNow()};pc.onconnectionstatechange=()=>{if(g===rtEpoch&&['failed','closed'].includes(pc.connectionState))rtFail()};
  const offer=await pc.createOffer();await pc.setLocalDescription(offer);
  if(pc.iceGatheringState!=='complete')await new Promise(resolve=>{const done=()=>{clearTimeout(timer);pc.removeEventListener('icegatheringstatechange',check);resolve()};const check=()=>{if(pc.iceGatheringState==='complete')done()};const timer=setTimeout(done,2500);pc.addEventListener('icegatheringstatechange',check)});
  if(g!==rtEpoch)return;
  const res=await api('/api/practice/realtime/start',{method:'POST',body:JSON.stringify({scenario:vpScenario,personality:vpRole,lang:rtLang,voice:rtVoice,consent:true,sdp:pc.localDescription.sdp})});
  if(g!==rtEpoch){rtRemoteEnd(res.id);return}rtId=res.id;rtDeadline=Date.now()+res.seconds*1000;
  await pc.setRemoteDescription({type:'answer',sdp:res.sdp});if(g!==rtEpoch)return;
  rtTimer=setInterval(()=>{if(g!==rtEpoch)return;if(Date.now()>=rtDeadline){rtFinish();return}if(rtPhase==='connecting'&&rtDeadline-Date.now()<res.seconds*1000-20000){rtFail();return}rtPaint()},250);rtPaint()
 }catch(e){if(g===rtEpoch)rtFail(e)}
}
document.addEventListener('change',e=>{if(e.target.id==='rtConsent')rtConsent=e.target.checked;if(e.target.id==='rtVoice')rtVoice=e.target.value});
document.addEventListener('change',e=>{if(e.target.id==='lang'&&rtPhase!=='idle'){rtClose();vpReset()}},true);
document.addEventListener('click',e=>{const b=e.target.closest('[data-rt]');if(!b||view!=='practice'||!isRegistered())return;switch(b.dataset.rt){
 case 'start':rtStart();break;
 case 'retry':rtClose();rtStart();break;
 case 'stop':rtFinish();break;
 case 'mute':rtMute=!rtMute;rtStream?.getAudioTracks().forEach(track=>track.enabled=!rtMute);b.textContent=rtMute?t('Включить микрофон','Mikrofonni yoqish','Unmute microphone'):t('Выключить микрофон','Mikrofonni o‘chirish','Mute microphone');break;
 case 'grade':for(const item of rtLines.values())rtRecord(item.role,(item.parts.join('')||item.interim||''));rtLines.clear();rtClose();if(vpMessages.some(m=>m.role==='user')){vpSend(true)}else{vpActive=true;vpRefresh();show(t('Введите свой ответ для оценки','Baholash uchun javobingizni kiriting','Enter your answer for assessment'))}break;
 case 'fallback':rtClose();vpMode=vpAvailable&&vpConsent?'ai':'rubric';if(!vpMessages.length){const opening=vpText(vpScenarioData().questions[0]);vpMessages.push({role:'assistant',text:opening,lang})}vpRefresh();break;
 }});
window.addEventListener('pagehide',()=>rtClose());

if(/\/staff(?:\/|\/index\.html)?$/.test(location.pathname)){staffRender();staffBoot()}else{render();bootAccount()}api("/api/health").then(x=>{status=x}).catch(()=>{});