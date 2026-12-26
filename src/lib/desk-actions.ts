import { recordTenantBill } from "@/lib/tenant-bills";
import { z } from "zod";
import type { DbClient } from "@/db/client";
import { calendarDay as day } from "@/lib/dates";
import * as desk from "@/lib/desk-ops";
import { closeFollowUp } from "@/lib/follow-up";
import { setOffersByStaff } from "@/lib/consent";
import { saveGuide, GUIDE_IMAGES } from "@/lib/guides";
import { inviteLogin, removeLogin, resetLogin, setLoginLevel } from "@/lib/logins";
import { correctContact, eraseContact } from "@/lib/people-records";
import { changePhoto, confirmListing, editListing, moveListing, releaseReservation } from "@/lib/listings";
import { settleMessage } from "@/lib/messages";
import { recordOwnerAnswer, DECISION_TARGETS } from "@/lib/owner-decisions";
import { attachSignedAgreement, createOwnerLink, createTenantLink, prepareOwnerOffer, type StaffActor, addRep, removeRep } from "@/lib/owner-onboarding";
import { activateManagementAgreement, addPropertyAsset, offboardOwnerManagement, updateKeyCustody, verifyOwnership } from "@/lib/properties";
import { proposeRenewal } from "@/lib/rent";
import { cancelServiceRequest, offboardVendor } from "@/lib/service-ops";
import { recordTenancyNotice, reversePayment } from "@/lib/tenancy-finance";
import { AMENITY_KEYS } from "@/config/amenities";

const id = z.string().uuid();
const paise = z.number().int().nonnegative().max(10_000_000_000);
const price = paise.refine((n) => n > 0, "Enter an amount above zero.");
const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Choose a month.");
const note = z.string().trim().min(3, "Write a short note.").max(1000);
const furnishing = z.enum(["unfurnished", "semi_furnished", "fully_furnished"]);
const photoIds = z.array(id).max(60).default([]);
const person = { fullName: z.string().trim().min(2).max(120), email: z.string().trim().email("Enter a full email address."), phone: z.string().trim().max(20).optional(), savedDetails: z.enum(["keep", "replace"]).optional() };

const action = <S extends z.ZodTypeAny>(schema: S, run: (db: DbClient, actor: StaffActor, input: z.output<S>) => Promise<unknown>) => ({ schema, run });
const by = (a: StaffActor) => ({ actorAccountId: a.accountId, correlationId: a.correlationId });

/** Every step staff can take from the desk, with what it needs. */
export const DESK_ACTIONS = {
  prepare_offer: action(
    z.object({
      ...person,
      leadId: id.optional(),
      propertyId: id.optional(),
      flat: z.object({
        complexId: id.optional(),
        newComplex: z.string().trim().min(2).max(120).optional(),
        newComplexAddress: z.string().trim().min(4).max(200).optional(),
        blockTower: z.string().trim().max(40).optional(),
        unit: z.string().trim().min(1).max(40),
        bhk: z.number().int().min(1).max(10),
        furnishing,
      }).refine((f) => f.complexId || (f.newComplex && f.newComplexAddress), "Choose a complex, or enter its name and address.").optional(),
      serviceScope: z.enum(["full_management", "leasing_only", "maintenance_only"]),
      visitFrequency: z.enum(["fortnightly", "monthly", "none"]),
      feeType: z.enum(["percentage", "fixed_paise"]),
      feeValue: z.number().nonnegative().max(10_000_000_000),
      placementFeePaise: paise,
      notes: z.string().max(2000).optional(),
    }).refine((o) => o.feeType !== "percentage" || o.feeValue <= 100, "A percentage fee cannot be above 100.")
      .refine((o) => (o.feeType === "percentage" ? Number(o.feeValue.toFixed(2)) === o.feeValue : Number.isInteger(o.feeValue)), "Use at most two decimals in the fee."),
    prepareOwnerOffer
  ),
  invite_login: action(z.object({ fullName: person.fullName, email: person.email, phone: person.phone, organisationId: id.optional(), dailyOnly: z.boolean().optional(), jobsOnly: z.boolean().optional() }), inviteLogin),
  set_login_level: action(z.object({ personId: id, dailyOnly: z.boolean() }), setLoginLevel),
  add_rep: action(z.object({ propertyId: id, fullName: person.fullName, email: person.email, phone: person.phone }), addRep),
  remove_rep: action(z.object({ ownershipId: id }), removeRep),
  save_guide: action(
    z.object({
      slug: z.string().regex(/^[a-z0-9-]{1,90}$/).optional(), title: z.string().trim().min(5, "Give the guide a title.").max(120), summary: z.string().trim().min(10, "Write one or two lines about the guide.").max(300),
      body: z.string().trim().min(40, "Write the guide.").max(20_000), image: z.string().refine((i) => GUIDE_IMAGES.some(([src]) => src === i), "Choose a picture."), published: z.boolean(),
    }),
    saveGuide
  ),
  reset_login: action(z.object({ personId: id }), resetLogin),
  remove_login: action(z.object({ personId: id }), removeLogin),
  remove_vendor: action(z.object({ vendorId: id }), (db, a, i) => offboardVendor(db, { ...i, ...by(a), reason: "Removed by staff" })),
  owner_link: action(z.object({ propertyId: id }), (db, a, i) => createOwnerLink(db, a, i.propertyId)),
  tenant_link: action(z.object({ tenancyId: id }), (db, a, i) => createTenantLink(db, a, i.tenancyId)),
  check_ownership: action(z.object({ ownershipId: id, decision: z.enum(["verified", "rejected"]) }), (db, a, i) =>
    verifyOwnership(db, { ...i, verifierAccountId: a.accountId, correlationId: a.correlationId })),
  attach_agreement: action(z.object({ agreementId: id, documentId: id }), attachSignedAgreement),
  start_management: action(z.object({ agreementId: id }), (db, a, i) => activateManagementAgreement(db, { ...i, ...by(a) })),
  end_management: action(z.object({ propertyId: id, ownerPersonId: id, reason: note }), (db, a, i) => offboardOwnerManagement(db, { ...i, ...by(a) })),
  add_keys: action(z.object({ propertyId: id, label: z.string().trim().min(2).max(80), custodyHolder: z.string().trim().min(2).max(80) }), (db, a, i) =>
    addPropertyAsset(db, { ...i, assetType: "key_set", ...by(a) })),
  move_keys: action(z.object({ assetId: id, propertyId: id, custodyHolder: z.string().trim().min(2).max(80) }), (db, a, i) => updateKeyCustody(db, { ...i, ...by(a) })),
  send_to_owner: action(z.object({ target: z.enum(["listing", "application"]), id, summary: z.string().trim().max(1000).optional() }), desk.sendToOwner),
  owner_answer: action(
    z.object({ target: z.enum(DECISION_TARGETS), id, decision: z.enum(["approved", "declined"]), note, version: z.number().int().optional() }),
    recordOwnerAnswer
  ),
  price_repair: action(
    z.object({ requestId: id, vendorId: id.optional(), newVendor: z.string().trim().min(2).max(120).optional(), amountPaise: price, scopeText: note, liability: z.enum(["owner", "tenant", "ipm"]).optional(), why: z.string().trim().max(300).optional() }),
    desk.priceRepair
  ),
  cancel_repair: action(z.object({ requestId: id, reason: note }), (db, a, i) => cancelServiceRequest(db, { ...i, ...by(a) })),
  tenant_paid: action(z.object({ requestId: id, amountPaise: price, billNumber: z.string().trim().min(1, "Enter the bill number.").max(60) }), (db, a, i) => recordTenantBill(db, { ...i, ...by(a) })),
  finish_repair: action(z.object({ workOrderId: id, invoiceNumber: z.string().trim().min(1, "Enter the bill number.").max(60), amountPaise: price, notes: note }), desk.finishRepair),
  record_visit: action(
    z.object({ propertyId: id, inspectionType: z.enum(["readiness", "preventive"]), condition: z.enum(["good", "fair", "defect", "urgent_defect"]), notes: note, photoIds }),
    desk.recordVisit
  ),
  move_tenant_in: action(
    z.object({
      propertyId: id, applicationId: id.optional(), tenant: z.object(person).optional(), agreementDocumentId: id, notes: note, photoIds,
      startDate: day, endDate: day, monthlyRentPaise: price, securityDepositPaise: paise,
    }).refine((i) => i.endDate > i.startDate, "The last day must come after the first day."),
    desk.moveTenantIn
  ),
  tenant_notice: action(z.object({ tenancyId: id, reason: note }), (db, a, i) => recordTenancyNotice(db, { ...i, ...by(a) })),
  propose_renewal: action(z.object({ tenancyId: id, newEndDate: day, newMonthlyRentPaise: price }), (db, a, i) => proposeRenewal(db, { ...i, ...by(a) })),
  move_tenant_out: action(
    z.object({ tenancyId: id, condition: z.enum(["good", "fair", "defect", "urgent_defect"]), notes: note, photoIds, keysReturned: z.literal(true), approvedDeductionsPaise: paise, leftOn: day.optional() }),
    desk.moveTenantOut
  ),
  record_rent: action(
    z.object({ tenancyId: id, periodKey: month, amountPaise: price.optional(), reference: z.string().trim().min(3).max(80).optional(), receivedOn: day.optional() }),
    desk.recordRent
  ),
  undo_payment: action(z.object({ paymentId: id, reason: note }), (db, a, i) => reversePayment(db, { ...i, ...by(a) })),
  record_deposit: action(z.object({ tenancyId: id, amountPaise: price, reference: z.string().trim().min(3, "Enter the bank reference.").max(80) }), desk.recordDeposit),
  undo_deposit: action(z.object({ receiptId: id, reason: note }), desk.undoDeposit),
  record_deposit_return: action(z.object({ tenancyId: id, reference: z.string().trim().min(3, "Enter the bank reference.").max(80) }), desk.recordDepositReturn),
  send_report: action(z.object({ propertyId: id, periodKey: month }), desk.sendMonthlyReport),
  fee_paid: action(z.object({ statementId: id, reference: z.string().trim().min(3, "Enter the bank reference.").max(80) }), desk.markFeePaid),
  release_reservation: action(z.object({ applicationId: id }), releaseReservation),
  edit_listing: action(
    z.object({
      listingId: id, expectedVersion: z.number().int(), headline: z.string().trim().min(5).max(160), description: z.string().trim().min(10).max(2000),
      monthlyRentPaise: price, securityDepositPaise: paise, availableFrom: day, amenities: z.array(z.enum(AMENITY_KEYS)).max(30),
      bhk: z.number().int().min(1).max(10), carpetAreaSqft: z.number().int().positive().max(100_000).optional(), furnishing,
    }),
    editListing
  ),
  move_listing: action(z.object({ listingId: id, move: z.enum(["pause", "withdraw", "reopen"]) }), moveListing),
  confirm_listing: action(z.object({ listingId: id }), confirmListing),
  change_photo: action(z.object({ listingId: id, photoId: id, change: z.enum(["remove", "cover"]) }), changePhoto),
  correct_contact: action(
    z.object({ kind: z.enum(["enquiry", "person"]), recordId: id, fullName: z.string().trim().min(2).max(120), email: z.string().trim().email("Enter a full email address.").optional(), phone: z.string().trim().max(20).optional(), bhk: z.number().int().min(1).max(6).optional(), maxRentInr: z.number().int().positive().max(10_000_000).optional() }),
    correctContact
  ),
  erase_contact: action(z.object({ kind: z.enum(["enquiry", "person"]), recordId: id }), eraseContact),
  set_offers: action(z.object({ leadId: id, wanted: z.boolean() }), setOffersByStaff),
  close_follow_up: action(z.object({ followUpId: id, outcome: z.enum(["spoke", "no_answer", "not_interested"]) }), closeFollowUp),
  settle_message: action(z.object({ messageId: id, result: z.enum(["delivered", "suppressed"]) }), settleMessage),
};

export type DeskActionName = keyof typeof DESK_ACTIONS;

/** Steps only a manager may take. */
export const MANAGER_ONLY: ReadonlySet<string> = new Set<DeskActionName>(["invite_login", "reset_login", "remove_login", "set_login_level", "remove_vendor", "erase_contact"]);
