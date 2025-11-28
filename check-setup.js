const fs = require('fs');
const path = require('path');

console.log('\n Talia AI Receptionist - Pre-flight Check\n');

let hasErrors = false;
const nodeVersion = process.version;
const majorVersion = parseInt(nodeVersion.slice(1).split('.')[0]);
console.log(` Node.js version: ${nodeVersion}`);
if (majorVersion < 18) {
  console.error('    Warning: Node.js 18+ recommended');
}

const expectedFiles = ['backend', 'frontend', 'README.md'];
const currentDir = process.cwd();
const filesExist = expectedFiles.every(file => 
  fs.existsSync(path.join(currentDir, file))
);

if (!filesExist) {
  console.error(' Error: Please run this script from the project root directory');
  hasErrors = true;
} else {
  console.log(' Project structure verified');
}

const backendEnvPath = path.join(currentDir, 'backend', '.env');
if (!fs.existsSync(backendEnvPath)) {
  console.error(' Error: backend/.env file not found');
  console.log(' Run: copy backend\\.env.example backend\\.env');
  hasErrors = true;
} else {
  const envContent = fs.readFileSync(backendEnvPath, 'utf8');
  if (!envContent.includes('OPENAI_API_KEY=sk-')) {
    console.warn(' Warning: OpenAI API key not set in backend/.env');
    console.log('  Add your key: OPENAI_API_KEY=sk-your-key-here');
  } else {
    console.log(' OpenAI API key configured');
  }
}

const backendNodeModules = path.join(currentDir, 'backend', 'node_modules');
const frontendNodeModules = path.join(currentDir, 'frontend', 'node_modules');

if (!fs.existsSync(backendNodeModules)) {
  console.error(' Backend dependencies not installed');
  console.log('  Run: cd backend && npm install');
  hasErrors = true;
} else {
  console.log(' Backend dependencies installed');
}

if (!fs.existsSync(frontendNodeModules)) {
  console.error(' Frontend dependencies not installed');
  console.log('  Run: cd frontend && npm install');
  hasErrors = true;
} else {
  console.log(' Frontend dependencies installed');
}

console.log('\n' + '='.repeat(50));
if (hasErrors) {
  console.log(' Pre-flight check failed - please fix errors above\n');
  process.exit(1);
} else {
  console.log(' Pre-flight check passed - ready to start!\n');
  console.log('Next steps:');
  console.log('  1. Terminal 1: cd backend && npm run dev');
  console.log('  2. Terminal 2: cd frontend && npm run dev');
  console.log('  3. Open: http://localhost:3000\n');
  process.exit(0);
}
