const express = require('express');
const { Command } = require('commander');
const multer = require('multer');
const fs = require('fs');
const path = require('path');
const swaggerJsdoc = require('swagger-jsdoc');
const swaggerUi = require('swagger-ui-express');

// Налаштування commander
const program = new Command();
program
.requiredOption('-h, --host <host>', 'Server host')
.requiredOption('-p, --port <port>', 'Server port')
.requiredOption('-c, --cache <path>', 'Cache directory path')
.parse(process.argv);

const options = program.opts();

// Створення директорій якщо не існують
if (!fs.existsSync(options.cache)) {
    fs.mkdirSync(options.cache, { recursive: true });
}

const uploadsDir = path.join(options.cache, 'uploads');
if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
}

// Налаштування multer для завантаження файлів
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, uploadsDir);
    },
    filename: (req, file, cb) => {
        const uniqueName = Date.now() + '-' + Math.round(Math.random() * 1E9) + path.extname(file.originalname);
        cb(null, uniqueName);
    }
});

const upload = multer({ storage: storage });

// Express app
const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// База даних (в пам'яті)
let inventory = {};
let currentId = 1;

// Swagger configuration
const swaggerOptions = {
    definition: {
        openapi: '3.0.0',
        info: {
            title: 'Inventory API',
            version: '1.0.0',
            description: 'API для управління інвентаризацією',
        },
        servers: [
            {
                url: `http://${options.host}:${options.port}`,
            },
        ],
    },
    apis: ['./main.js'],
};

const swaggerSpec = swaggerJsdoc(swaggerOptions);
app.use('/docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));

/**
 * @swagger
 * /RegisterForm.html:
 *   get:
 *     summary: Веб форма для реєстрації пристрою
 *     responses:
 *       200:
 *         description: HTML форма
 */
app.get('/RegisterForm.html', (req, res) => {
    res.sendFile(path.join(__dirname, 'RegisterForm.html'));
});

/**
 * @swagger
 * /SearchForm.html:
 *   get:
 *     summary: Веб форма для пошуку пристрою
 *     responses:
 *       200:
 *         description: HTML форма
 */
app.get('/SearchForm.html', (req, res) => {
    res.sendFile(path.join(__dirname, 'SearchForm.html'));
});

/**
 * @swagger
 * /register:
 *   post:
 *     summary: Реєстрація нового пристрою
 *     requestBody:
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             properties:
 *               inventory_name:
 *                 type: string
 *                 description: Ім'я речі (обов'язкове)
 *               description:
 *                 type: string
 *                 description: Опис речі
 *               photo:
 *                 type: string
 *                 format: binary
 *                 description: Фото зображення
 *     responses:
 *       201:
 *         description: Річ успішно зареєстрована
 *       400:
 *         description: Ім'я не задано
 */
app.post('/register', upload.single('photo'), (req, res) => {
    const { inventory_name, description } = req.body;

    if (!inventory_name) {
        return res.status(400).send('Ім\'я речі є обов\'язковим');
    }

    const id = currentId++;
    const photoPath = req.file ? `/inventory/${id}/photo` : null;

    inventory[id] = {
        id,
        inventory_name,
        description: description || '',
        photo: req.file ? req.file.filename : null,
        photoUrl: photoPath
    };

    res.status(201).json({
        message: 'Річ успішно зареєстрована',
        id,
        inventory: inventory[id]
    });
});

/**
 * @swagger
 * /inventory:
 *   get:
 *     summary: Отримання списку всіх інвентаризованих речей
 *     responses:
 *       200:
 *         description: Список речей
 */
app.get('/inventory', (req, res) => {
    const items = Object.values(inventory).map(item => ({
        id: item.id,
        inventory_name: item.inventory_name,
        description: item.description,
        photoUrl: item.photoUrl
    }));
    res.status(200).json(items);
});

/**
 * @swagger
 * /inventory/{id}:
 *   get:
 *     summary: Отримання інформації про конкретну річ
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *     responses:
 *       200:
 *         description: Інформація про річ
 *       404:
 *         description: Річ не знайдена
 */
app.get('/inventory/:id', (req, res) => {
    const id = parseInt(req.params.id);
    const item = inventory[id];

    if (!item) {
        return res.status(404).send('Річ не знайдена');
    }

    res.status(200).json(item);
});

/**
 * @swagger
 * /inventory/{id}:
 *   put:
 *     summary: Оновлення імені або опису конкретної речі
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *     requestBody:
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               inventory_name:
 *                 type: string
 *               description:
 *                 type: string
 *     responses:
 *       200:
 *         description: Річ оновлена
 *       404:
 *         description: Річ не знайдена
 */
app.put('/inventory/:id', (req, res) => {
    const id = parseInt(req.params.id);
    const item = inventory[id];

    if (!item) {
        return res.status(404).send('Річ не знайдена');
    }

    const { inventory_name, description } = req.body;

    if (inventory_name) item.inventory_name = inventory_name;
    if (description) item.description = description;

    res.status(200).json(item);
});

/**
 * @swagger
 * /inventory/{id}/photo:
 *   get:
 *     summary: Отримання фото зображення конкретної речі
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *     responses:
 *       200:
 *         description: Фото зображення
 *       404:
 *         description: Фото не знайдене
 */
app.get('/inventory/:id/photo', (req, res) => {
    const id = parseInt(req.params.id);
    const item = inventory[id];

    if (!item || !item.photo) {
        return res.status(404).send('Фото не знайдене');
    }

    const photoPath = path.join(uploadsDir, item.photo);
    res.setHeader('Content-Type', 'image/jpeg');
    res.sendFile(photoPath);
});

/**
 * @swagger
 * /inventory/{id}/photo:
 *   put:
 *     summary: Оновлення фото зображення конкретної речі
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *     requestBody:
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             properties:
 *               photo:
 *                 type: string
 *                 format: binary
 *     responses:
 *       200:
 *         description: Фото оновлене
 *       404:
 *         description: Річ не знайдена
 */
app.put('/inventory/:id/photo', upload.single('photo'), (req, res) => {
    const id = parseInt(req.params.id);
    const item = inventory[id];

    if (!item) {
        return res.status(404).send('Річ не знайдена');
    }

    // Видалити старе фото
    if (item.photo) {
        const oldPhotoPath = path.join(uploadsDir, item.photo);
        if (fs.existsSync(oldPhotoPath)) {
            fs.unlinkSync(oldPhotoPath);
        }
    }

    item.photo = req.file.filename;
    item.photoUrl = `/inventory/${id}/photo`;

    res.status(200).json(item);
});

/**
 * @swagger
 * /inventory/{id}:
 *   delete:
 *     summary: Видалення інвентаризованої речі зі списку
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *     responses:
 *       200:
 *         description: Річ видалена
 *       404:
 *         description: Річ не знайдена
 */
app.delete('/inventory/:id', (req, res) => {
    const id = parseInt(req.params.id);
    const item = inventory[id];

    if (!item) {
        return res.status(404).send('Річ не знайдена');
    }

    // Видалити фото
    if (item.photo) {
        const photoPath = path.join(uploadsDir, item.photo);
        if (fs.existsSync(photoPath)) {
            fs.unlinkSync(photoPath);
        }
    }

    delete inventory[id];
    res.status(200).json({ message: 'Річ успішно видалена', id });
});

/**
 * @swagger
 * /search:
 *   get:
 *     summary: Обробка запиту пошуку пристрою за ID
 *     parameters:
 *       - in: query
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *       - in: query
 *         name: includePhoto
 *         schema:
 *           type: boolean
 *     responses:
 *       200:
 *         description: Знайдена річ
 *       404:
 *         description: Річ не знайдена
 */
app.get('/search', (req, res) => {
    const id = parseInt(req.query.id);
    const includePhoto = req.query.includePhoto === 'on';

    const item = inventory[id];

    if (!item) {
        return res.status(404).send('Річ не знайдена');
    }

    let description = item.description;
    if (includePhoto && item.photoUrl) {
        description += ` <br><a href="${item.photoUrl}">Переглянути фото</a>`;
    }

    res.status(200).send(`
    <h1>Знайдена річ</h1>
    <p><strong>ID:</strong> ${item.id}</p>
    <p><strong>Назва:</strong> ${item.inventory_name}</p>
    <p><strong>Опис:</strong> ${description}</p>
    `);
});

// Middleware для невідомих методів
app.use((req, res) => {
    res.status(405).send('Method Not Allowed');
});

// Запуск сервера
app.listen(options.port, options.host, () => {
    console.log(`Сервер запущено на http://${options.host}:${options.port}`);
    console.log(`Swagger документація: http://${options.host}:${options.port}/docs`);
});
