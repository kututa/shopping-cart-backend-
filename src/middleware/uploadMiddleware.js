const multer = require('multer');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

const uploadDirectory = path.join(
    __dirname,
    '../../uploads/products'
);

// Ensure the upload directory exists.
fs.mkdirSync(uploadDirectory, { recursive: true });

const allowedMimeTypes = {
    'image/jpeg': '.jpg',
    'image/png': '.png',
    'image/webp': '.webp'
};

const storage = multer.diskStorage({
    destination: (req, file, callback) => {
        callback(null, uploadDirectory);
    },

    filename: (req, file, callback) => {
        const extension = allowedMimeTypes[file.mimetype];
        const filename = `${crypto.randomUUID()}${extension}`;

        callback(null, filename);
    }
});

const fileFilter = (req, file, callback) => {
    if (!allowedMimeTypes[file.mimetype]) {
        return callback(
            new Error('Only JPEG, PNG and WebP images are allowed.')
        );
    }

    callback(null, true);
};

const upload = multer({
    storage,
    fileFilter,
    limits: {
        fileSize: 5 * 1024 * 1024,
        files: 1
    }
});

const uploadProductImage = (req, res, next) => {
    upload.single('image')(req, res, (error) => {
        if (error) {
            error.statusCode = 400;

            if (error instanceof multer.MulterError &&
                error.code === 'LIMIT_FILE_SIZE') {
                error.message = 'Image size must not exceed 5 MB.';
            }

            return next(error);
        }

        next();
    });
};

module.exports = uploadProductImage;
