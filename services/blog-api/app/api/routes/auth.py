from fastapi import APIRouter, BackgroundTasks, status

from app.api.deps import DbSession
from app.schemas import (
    EmailCheckRequest,
    EmailCheckResponse,
    LoginRequest,
    MessageResponse,
    ResendVerificationRequest,
    TokenResponse,
    UserCreate,
    UserMe,
    VerifyEmailRequest,
)
from app.services import auth as auth_service
from app.services.mailer import send_email_safely

router = APIRouter(prefix="/auth", tags=["auth"])

RESEND_MESSAGE = "If that account exists and is not verified yet, a new link is on its way."


def _queue_verification_email(tasks: BackgroundTasks, user) -> None:
    subject, text, html = auth_service.verification_email(user)
    # Sent after the response, so a slow mail server doesn't slow down sign-up.
    tasks.add_task(send_email_safely, user.email, subject, text, html)


@router.post("/check-email", response_model=EmailCheckResponse)
def check_email(data: EmailCheckRequest, db: DbSession):
    """Step 1 of sign-up: can this email be used to register?"""
    return auth_service.check_email(db, data.email)


@router.post("/register", response_model=UserMe, status_code=status.HTTP_201_CREATED)
def register(data: UserCreate, db: DbSession, tasks: BackgroundTasks):
    """Step 2: create the (unverified) account and email a verification link."""
    user = auth_service.register(db, data)
    if user := auth_service.should_send_verification(db, user.username):
        _queue_verification_email(tasks, user)
    return user


@router.post("/resend-verification", response_model=MessageResponse, status_code=status.HTTP_202_ACCEPTED)
def resend_verification(data: ResendVerificationRequest, db: DbSession, tasks: BackgroundTasks):
    # Same answer whether or not the account exists, so this can't be used to probe accounts.
    if user := auth_service.should_send_verification(db, data.identifier):
        _queue_verification_email(tasks, user)
    return MessageResponse(detail=RESEND_MESSAGE)


@router.post("/verify-email", response_model=TokenResponse)
def verify_email(data: VerifyEmailRequest, db: DbSession):
    """Step 3: the link from the email. Verifies the address and logs the user in."""
    token, user = auth_service.verify_email(db, data.token)
    return TokenResponse(access_token=token, user=UserMe.model_validate(user))


@router.post("/login", response_model=TokenResponse)
def login(data: LoginRequest, db: DbSession):
    """Log in with username or email. 403 "email not verified" until the link is clicked."""
    token, user = auth_service.login(db, data.username, data.password)
    return TokenResponse(access_token=token, user=UserMe.model_validate(user))
