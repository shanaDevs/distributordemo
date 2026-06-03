// Use nodemon programmatically to avoid path issues
const nodemon = require('nodemon');

nodemon({
    script: 'server.js',
    ext: 'js json',
    ignore: ['node_modules/*', 'client/*'],
    watch: ['server.js', 'config', 'controllers', 'middleware', 'models', 'routes', 'utils', 'services']
});

nodemon.on('start', () => {
    console.log('✅ Server is starting...');
}).on('restart', (files) => {
    console.log('🔄 Server restarted due to changes in:', files);
}).on('crash', () => {
    console.error('❌ Server crashed!');
}).on('exit', () => {
    console.log('👋 Server exited');
});

