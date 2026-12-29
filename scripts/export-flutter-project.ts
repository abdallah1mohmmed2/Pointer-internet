import fs from 'node:fs';
import path from 'node:path';
import { PROJECT_FILES } from '../src/data/flutterProject';

const outputRoot = path.resolve(process.argv[2] ?? 'flutter_app');
const write = (relativePath: string, content: string) => {
  const target = path.join(outputRoot, relativePath);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, content.endsWith('\n') ? content : content + '\n', 'utf8');
};

for (const file of PROJECT_FILES) {
  let content = file.code;
  if (file.path === 'lib/main.dart') {
    content = content.replaceAll('cardTheme: CardTheme(', 'cardTheme: CardThemeData(');
  }
  if (file.path === 'lib/services/network_speed_service.dart') {
    content = content
      .replace("import 'dart:async';", "import 'dart:async';\nimport 'dart:convert';\nimport 'dart:io';")
      .replace(
        "final raw =\n          await _channel.invokeMapMethod<String, dynamic>('getNetworkBytes');",
        "final raw = await _readNetworkBytes();",
      )
      .replace(
        'قراءة TrafficStats متاحة على أجهزة Android فقط.',
        'القياس المباشر متاح على Android وWindows فقط.',
      );

    const reader = [
      '  Future<Map<String, dynamic>?> _readNetworkBytes() async {',
      '    if (Platform.isWindows) {',
      "      const command = r'''",
      '        $stats = Get-NetAdapterStatistics -ErrorAction Stop;',
      '        $rx = ($stats | Measure-Object -Property ReceivedBytes -Sum).Sum;',
      '        $tx = ($stats | Measure-Object -Property SentBytes -Sum).Sum;',
      '        [ordered]@{ rxBytes = [long]$rx; txBytes = [long]$tx } |',
      '          ConvertTo-Json -Compress',
      "      ''';",
      '      final result = await Process.run(',
      "        'powershell.exe',",
      "        <String>['-NoProfile', '-NonInteractive', '-Command', command],",
      '        runInShell: true,',
      '      );',
      '      if (result.exitCode != 0) {',
      '        throw PlatformException(',
      "          code: 'WINDOWS_NETWORK_STATS_ERROR',",
      '          message: (result.stderr as String).trim(),',
      '        );',
      '      }',
      '      final decoded = jsonDecode(result.stdout as String) as Map<String, dynamic>;',
      '      return <String, dynamic>{',
      "        'rxBytes': (decoded['rxBytes'] as num?)?.toInt() ?? 0,",
      "        'txBytes': (decoded['txBytes'] as num?)?.toInt() ?? 0,",
      "        'supported': true,",
      "        'timestampMs': DateTime.now().millisecondsSinceEpoch,",
      '      };',
      '    }',
      '',
      '    if (Platform.isAndroid) {',
      "      return _channel.invokeMapMethod<String, dynamic>('getNetworkBytes');",
      '    }',
      '',
      "    throw MissingPluginException('Live traffic counters are supported on Android and Windows.');",
      '  }',
      '',
      '',
    ].join('\n');
    content = content.replace(
      '  Future<void> _sampleTraffic() async {',
      reader + '  Future<void> _sampleTraffic() async {',
    );
    content = content.replace(
      "    } on PlatformException catch (e) {\n      _errorMessage = e.message ?? 'تعذر قراءة بيانات الشبكة من النظام.';\n      _safeNotify();\n    }\n  }",
      "    } on PlatformException catch (e) {\n      _errorMessage = e.message ?? 'تعذر قراءة بيانات الشبكة من النظام.';\n      _safeNotify();\n    } catch (e) {\n      _errorMessage = 'تعذر قراءة عدادات الشبكة: $e';\n      _safeNotify();\n    }\n  }",
    );
  }
  write(file.path, content);
}

const testFile = [
  "import 'package:flutter_test/flutter_test.dart';",
  "import 'package:speed_monitor/utils/speed_formatter.dart';",
  '',
  'void main() {',
  "  group('SpeedFormatter', () {",
  "    test('formats bytes per second', () {",
  "      expect(SpeedFormatter.formatSpeed(512).combined, '512 B/s');",
  '    });',
  '',
  "    test('formats kilobytes per second', () {",
  "      expect(SpeedFormatter.formatSpeed(2048).combined, '2.0 KB/s');",
  '    });',
  '',
  "    test('formats megabytes per second', () {",
  "      expect(SpeedFormatter.formatSpeed(2 * 1024 * 1024).combined, '2.00 MB/s');",
  '    });',
  '',
  "    test('guards negative and non-finite values', () {",
  "      expect(SpeedFormatter.formatSpeed(-10).combined, '0 B/s');",
  "      expect(SpeedFormatter.formatSpeed(double.infinity).combined, '0 B/s');",
  '    });',
  '',
  "    test('formats cumulative totals', () {",
  "      expect(SpeedFormatter.formatTotalBytes(1024), '1.0 KB');",
  '    });',
  '  });',
  '}',
].join('\n');
write('test/speed_formatter_test.dart', testFile);
const generatedWidgetTest = path.join(outputRoot, 'test/widget_test.dart');
if (fs.existsSync(generatedWidgetTest)) fs.rmSync(generatedWidgetTest);
console.log('Exported ' + PROJECT_FILES.length + ' Flutter source files to ' + outputRoot);
console.log('Applied Material 3 CardThemeData compatibility and Windows network counters.');
