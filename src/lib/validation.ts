import { z } from "zod";
import { PROJECT_STATUSES, STATUSES } from "./constants";

export const passwordSchema = z.string().min(10, "Use at least 10 characters for the password.").max(200, "That password is too long.");
export const uuid = z.uuid("Invalid id.");
const color = z.string().regex(/^#[0-9a-f]{6}$/i, "Pick a color.");
const day = z.iso.date("Enter a valid date.");
const name = z.string().trim().min(1, "Enter a name.").max(80, "Keep the name under 80 characters.");
const email = z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address.").max(200));

const PRESET_AVATAR_RE = /^\/avatars\/avatar-[1-8]\.jpg$/;
const DATA_IMAGE_RE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
export const avatarUrlSchema = z
  .string()
  .max(250_000, "That profile image is too large. Choose a smaller image.")
  .refine(
    (v) => PRESET_AVATAR_RE.test(v) || DATA_IMAGE_RE.test(v),
    "Choose one of the built-in avatars or upload a PNG, JPEG, or WebP image.",
  )
  .nullable();

export const genderSchema = z.enum(["male", "female"]);
export const profileSchema = z.object({ name, email, avatarUrl: avatarUrlSchema.optional() });
export const newUserSchema = z.object({
  username: z.string().trim().toLowerCase()
    .regex(/^[a-z0-9][a-z0-9._-]{1,31}$/, "Usernames are 2 to 32 letters, numbers, dots, dashes or underscores."),
  email,
  name,
  role: z.enum(["admin", "member"]),
  gender: genderSchema.nullable().optional(),
  teamIds: z.array(uuid).max(200),
});
export const editUserSchema = z.object({
  name,
  email,
  role: z.enum(["admin", "member"]),
  gender: genderSchema.nullable().optional(),
  active: z.boolean(),
  teamIds: z.array(uuid).max(200),
});

export const teamSchema = z.object({
  name,
  key: z.string().trim().toUpperCase().regex(/^[A-Z][A-Z0-9]{1,5}$/, "Keys are 2 to 6 letters or numbers, starting with a letter."),
  color,
  memberIds: z.array(uuid).max(1000),
});
export const labelSchema = z.object({ name: name.max(30, "Keep the label under 30 characters."), color });
export const projectSchema = z.object({
  teamId: uuid, name, description: z.string().max(10000), status: z.enum(PROJECT_STATUSES), targetDate: day.nullable(),
});

const issueFields = {
  title: z.string().trim().min(1, "Enter a title.").max(300, "Keep the title under 300 characters."),
  description: z.string().max(50000, "The description is too long."),
  status: z.enum(STATUSES),
  priority: z.number().int().min(0).max(4),
  assigneeId: uuid.nullable(),
  projectId: uuid.nullable(),
  dueDate: day.nullable(),
  labelIds: z.array(uuid).max(20, "Use at most 20 labels."),
};
export const newIssueSchema = z.object({ teamId: uuid, ...issueFields });
export const issuePatchSchema = z.object({ ...issueFields, sortOrder: z.number() }).partial();
export const commentSchema = z.string().trim().min(1, "Write a comment first.").max(20000, "That comment is too long.");

export const noteColorSchema = z.enum(["yellow", "pink", "mint", "sky"]);
export const monthKeySchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Pick a valid month.");
export const dailyUpdateSchema = z
  .object({
    workDate: day,
    status: z.enum(["work", "leave"]),
    content: z.string().trim().max(10000, "Keep the daily update under 10,000 characters.").default(""),
    blockers: z.string().trim().max(2000, "Keep blockers under 2,000 characters.").default(""),
    noteColor: noteColorSchema.default("yellow"),
  })
  .refine((v) => v.status === "leave" || v.content.length > 0, {
    message: "Write your daily work update before saving.",
    path: ["content"],
  });
