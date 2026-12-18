// PM2 process file for the EC2 server. Start or reload with:
//   pm2 startOrReload ecosystem.config.js --update-env
// The app reads its settings from .env (ConfigModule), so nothing secret lives here.
module.exports = {
  apps: [
    {
      name: 'recon-api',
      cwd: __dirname,
      script: 'dist/src/main.js',
      instances: 1,
      exec_mode: 'fork',
      // t3.micro has 1 GB of RAM: restart before the box starts swapping hard.
      max_memory_restart: '450M',
      // Give in-flight requests time to finish on reload.
      kill_timeout: 10000,
      time: true,
    },
  ],
};
