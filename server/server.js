const { initDatabase } = require("../database/db");
const { createApp } = require("../backend/app");

const port = Number(process.env.PORT || 3000);

initDatabase()
  .then(() => {
    const app = createApp();
    app.listen(port, () => {
      console.log(`MaternalCare Pro berjalan di http://localhost:${port}`);
    });
  })
  .catch((error) => {
    console.error("Gagal menginisialisasi database:", error);
    process.exit(1);
  });
