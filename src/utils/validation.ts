import AppError from "./AppError";

export const isNonEmptyString = (value: unknown) => {
  return typeof value === "string" && value.trim().length > 0;
};

export const isPositiveInt = (value: unknown) => {
  return typeof value === "number" && Number.isInteger(value) && value > 0;
};

export const isValidDate = (value: unknown) => {
  return typeof value === "string" && !isNaN(new Date(value).getTime());
};

export const parseId = (value: unknown) => {
  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0) {
    throw new AppError(400, "Invalid id");
  }
  return id;
};
