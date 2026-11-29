import multer from "multer";

const storage = multer.memoryStorage();

export const uploadCourseThumbnail = multer({
  storage,
  limits: {
    fileSize: 5 * 1024 * 1024,
  },
  fileFilter: (req, file, callback) => {
    if (!/^image\/(jpeg|png|webp)$/i.test(file.mimetype)) {
      return callback(new multer.MulterError("LIMIT_UNEXPECTED_FILE", file.fieldname));
    }
    callback(null, true);
  },
}).single("thumbnail");
