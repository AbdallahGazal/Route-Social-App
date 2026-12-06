import multer, { diskStorage, Multer } from "multer";

export function multerUpload(): Multer {
  return multer({ storage: diskStorage({}) });
}

export function multerUploadSingle(fieldName: string) {
  return multerUpload().single(fieldName);
}

export function multerUploadArray(fieldName: string, maxCount: number) {
  return multerUpload().array(fieldName, maxCount);
}
