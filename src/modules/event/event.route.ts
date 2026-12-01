import { Router } from "express";
import auth from "../../middleware/auth.middleware";
import { eventController } from "./event.controller";

const router = Router();

router.post("/", auth("organizer"), eventController.createEvent);
router.get("/", eventController.getAllEvents);
router.get("/:id", eventController.getSingleEvent);
router.patch("/:id", auth("organizer"), eventController.updateEvent);
router.delete("/:id", auth("organizer"), eventController.deleteEvent);

export const eventRoutes = router;
