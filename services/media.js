const { HeadObjectCommand } = require("@aws-sdk/client-s3");
const s3 = require("../config/s3");

exports.validateMedia = async (mediaKey, userId) => {
  if (!mediaKey) return {};

  if (
    typeof mediaKey !== "string" ||
    !mediaKey.startsWith(`uploads/${userId}/`)
  ) {
    throw new Error("Invalid media key");
  }

  const file = await s3.send(
    new HeadObjectCommand({
      Bucket: process.env.AWS_BUCKET_NAME,
      Key: mediaKey,
    }),
  );

  return {
    mediaKey,
    mediaType: file.ContentType,
    fileSize: file.ContentLength,
  };
};
