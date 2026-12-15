package cc.betteradmin.account;

import java.io.IOException;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import cc.betteradmin.api.AccountApi;
import cc.betteradmin.common.BusinessException;
import cc.betteradmin.common.OperatorContexts;
import cc.betteradmin.common.RequestBodies;
import cc.betteradmin.model.AccountAvatarResponse;
import cc.betteradmin.model.AccountEmailUpdateRequest;
import cc.betteradmin.model.AccountGetProfile200Response;
import cc.betteradmin.model.AccountPasswordUpdateRequest;
import cc.betteradmin.model.AccountProfileUpdateRequest;
import cc.betteradmin.model.AccountUpdatePassword200Response;
import cc.betteradmin.model.AccountUploadAvatar200Response;
import jakarta.validation.Valid;

/**
 * 我的账户控制器——实现契约生成的 AccountApi（仅登录态，无权限位要求）。
 * 头像上传的 413 / 缺文件 400 由 multipart 上限与全局异常处理器映射为契约错误码。
 */
@RestController
public class AccountController implements AccountApi {

	private final AccountService accountService;

	public AccountController(AccountService accountService) {
		this.accountService = accountService;
	}

	private static String currentUserId() {
		String userId = OperatorContexts.currentUserId();
		if (userId == null) {
			throw BusinessException.unauthorized();
		}
		return userId;
	}

	@Override
	public ResponseEntity<AccountGetProfile200Response> accountGetProfile() {
		return ResponseEntity.ok(new AccountGetProfile200Response()
				.data(accountService.getProfile(currentUserId())));
	}

	@Override
	public ResponseEntity<AccountGetProfile200Response> accountUpdateProfile(
			@Valid AccountProfileUpdateRequest accountProfileUpdateRequest) {
		return ResponseEntity.ok(new AccountGetProfile200Response()
				.data(accountService.updateProfile(currentUserId(), accountProfileUpdateRequest,
						RequestBodies.currentJson())));
	}

	@Override
	public ResponseEntity<AccountGetProfile200Response> accountUpdateEmail(
			@Valid AccountEmailUpdateRequest accountEmailUpdateRequest) {
		return ResponseEntity.ok(new AccountGetProfile200Response()
				.data(accountService.updateEmail(currentUserId(), accountEmailUpdateRequest)));
	}

	@Override
	public ResponseEntity<AccountUpdatePassword200Response> accountUpdatePassword(
			@Valid AccountPasswordUpdateRequest accountPasswordUpdateRequest) {
		accountService.updatePassword(currentUserId(), accountPasswordUpdateRequest);
		return ResponseEntity.ok(new AccountUpdatePassword200Response().data(null));
	}

	@Override
	public ResponseEntity<AccountUploadAvatar200Response> accountUploadAvatar(MultipartFile file) {
		if (file == null) {
			throw new BusinessException(400, "AVATAR_FILE_INVALID", "未提供头像文件");
		}
		try {
			var result = accountService.updateAvatar(currentUserId(), file.getContentType(), file.getSize(),
					file.getBytes());
			return ResponseEntity.ok(new AccountUploadAvatar200Response()
					.data(new AccountAvatarResponse().avatar(result.avatar())));
		} catch (IOException e) {
			throw new BusinessException(500, "AVATAR_UPLOAD_FAILED", "头像上传失败，请稍后重试");
		}
	}

	@Override
	public ResponseEntity<AccountGetProfile200Response> accountDeleteAvatar() {
		return ResponseEntity.ok(new AccountGetProfile200Response()
				.data(accountService.deleteAvatar(currentUserId())));
	}
}
