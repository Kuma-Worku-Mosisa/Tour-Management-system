import pathlib
import re

root = pathlib.Path(__file__).resolve().parents[1]

required_files = [
    'backend/core/Request.php',
    'backend/core/Response.php',
    'backend/core/Validator.php',
    'backend/core/Logger.php',
    'backend/core/Router.php',
    'backend/core/ErrorHandler.php',
    'backend/routes/api.php',
    'backend/public/index.php',
]

missing = [path for path in required_files if not (root / path).is_file()]
if missing:
    raise SystemExit('Missing Phase 3 files: ' + ', '.join(missing))

php_files = [root / path for path in required_files]
balanced = {}
for path in php_files:
    text = path.read_text(encoding='utf-8')
    balanced[path.name] = text.count('{') == text.count('}')

failed = [name for name, result in balanced.items() if not result]
if failed:
    raise SystemExit('Unbalanced braces: ' + ', '.join(failed))

response = (root / 'backend/core/Response.php').read_text(encoding='utf-8')
for envelope_field in ('status', 'message', 'data', 'errors'):
    if "'.status.'" not in response.replace("'", "'.") and f"'{envelope_field}'" not in response:
        raise SystemExit(f'Missing response envelope field: {envelope_field}')

database = (root / 'backend/config/database.php').read_text(encoding='utf-8')
if 'PDO::ATTR_EMULATE_PREPARES => false' not in database:
    raise SystemExit('Native PDO prepared statements are not configured.')

print('PASS: Phase 3 source inventory')
print('PASS: PHP brace balance')
print('PASS: SRS response envelope fields')
print('PASS: Native PDO prepared-statement configuration')
