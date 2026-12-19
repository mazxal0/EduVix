package main

import (
	"strings"

	"github.com/gofiber/fiber/v2"
)

func russian(c *fiber.Ctx) bool {
	return c.Get("X-EduVix-Language") == "ru"
}

func localMessage(ru bool, message string) string {
	if ru {
		if translation, ok := russianMessages[message]; ok {
			return translation
		}
		if suffix, ok := strings.CutPrefix(message, "Schedule conflict "); ok {
			return "Пересечение в расписании " + suffix
		}
	}
	return message
}

var russianMessages = map[string]string{
	"Check page design":                                            "Проверьте шаблон и цвет страницы",
	"Check page sections":                                          "Проверьте заголовки и текст блоков",
	"Check package size and price":                                 "Проверьте количество занятий и стоимость",
	"This lesson is already covered by a package":                  "Это занятие уже оплачено по абонементу",
	"New trial booking":                                            "Новая запись на пробное занятие",
	"Trial starts soon":                                            "Скоро пробное занятие",
	"Lesson starts soon":                                           "Скоро занятие",
	"Notifications enabled. /stop to disconnect.":                  "Уведомления включены. Для отключения отправьте /stop.",
	"This time is unavailable. Choose another slot.":               "Это время недоступно. Выберите другое.",
	"Choose a future time and 10–180 minutes.":                     "Выберите время в будущем и длительность от 10 до 180 минут.",
	"Check your name and email.":                                   "Проверьте имя и электронную почту.",
	"A student has already started a later attempt":                "У ученика уже начата попытка с большим номером",
	"Access expired. View and export are available.":               "Срок доступа истёк. Доступны просмотр и экспорт",
	"Access expired. You can still view and export data.":          "Срок доступа истёк. Данные доступны для чтения и экспорта",
	"Account not found":                                            "Аккаунт не найден",
	"Answer count must match task count":                           "Число ответов не совпадает с числом заданий",
	"Answer too long":                                              "Ответ слишком длинный",
	"Assignment not found":                                         "Работа не найдена",
	"Assignment unavailable":                                       "Работа недоступна",
	"Assignment unavailable or attempts already exceed this limit": "Работа недоступна или число попыток меньше уже начатого",
	"Attempt already submitted":                                    "Попытка уже сдана",
	"Attempt changed, not started or expired":                      "Попытка изменилась, не начата или время истекло",
	"Check amount":                                                 "Проверьте сумму",
	"Check assignment contents":                                    "Проверьте состав работы",
	"Check attempts and answer visibility":                         "Проверьте число попыток и показ ответов",
	"Check deadline":                                               "Проверьте срок",
	"Check field lengths and amount":                               "Проверьте длину полей и сумму",
	"Check format, solution and attachments":                       "Проверьте формат, решение и вложения",
	"Check local time":                                             "Проверьте местное время",
	"Check name, email, role and password (10–72 bytes)":           "Проверьте имя, почту, роль и пароль (10–72 байта)",
	"Check scores":                                                 "Проверьте баллы",
	"Check task fields":                                            "Проверьте поля задания",
	"Check the link and password length":                           "Проверьте ссылку и длину пароля",
	"Check time zone, hours and interval":                          "Проверьте часовой пояс, часы и шаг",
	"Check topic, difficulty, time and matching mode":              "Проверьте тему, сложность, время и тип сравнения",
	"Check your email address":                                     "Проверьте адрес почты",
	"Check your name and theme":                                    "Проверьте имя и тему",
	"Check your name, email and password (10–72 bytes)":            "Проверьте имя, почту и пароль (10–72 байта)",
	"Choose 1 to 104 lessons":                                      "Выберите от 1 до 104 занятий",
	"Choose a topic, number and format":                            "Укажите тему, номер и формат",
	"Choose an image up to 5 MB":                                   "Выберите изображение до 5 МБ",
	"Comment is too long":                                          "Комментарий слишком длинный",
	"Data changed. Refresh and retry.":                             "Данные изменились. Обновите страницу и повторите действие",
	"Database unavailable":                                         "База данных недоступна",
	"Duration must be 5 to 720 minutes":                            "Длительность от 5 до 720 минут",
	"Email already in use":                                         "Эта почта уже используется",
	"Enter a cancellation reason":                                  "Укажите причину отмены",
	"Enter a reason for adjustment":                                "Укажите причину корректировки",
	"Enter a subject":                                              "Укажите предмет",
	"Enter student name":                                           "Укажите имя ученика",
	"Enter title, format, duration and 1 to 50 tasks":              "Укажите название, формат, время и от 1 до 50 заданий",
	"Image storage is not configured":                              "Хранилище изображений не настроено",
	"Image unavailable":                                            "Изображение недоступно",
	"Incorrect email or password":                                  "Неверная почта или пароль",
	"Instructions too long":                                        "Инструкция слишком длинная",
	"Invalid data":                                                 "Некорректные данные",
	"Invitation is for students only":                              "Приглашение предназначено для ученика",
	"Lesson already completed":                                     "Занятие уже проведено",
	"Link expired. Request a new one.":                             "Ссылка устарела. Запросите новую",
	"Missing operation key":                                        "Нет ключа операции",
	"No tasks require manual grading":                              "В работе нет заданий для ручной проверки",
	"Only active students without an account can be invited.":      "Пригласить можно только активного ученика без аккаунта",
	"Permission denied":                                            "Недостаточно прав",
	"Record not found":                                             "Запись не найдена",
	"Refund exceeds payments received":                             "Возврат превышает полученные оплаты",
	"Restore the lesson first":                                     "Сначала восстановите занятие",
	"Retry unavailable. Refresh the page.":                         "Новая попытка недоступна. Обновите страницу",
	"Score exceeds the task limit":                                 "Баллы выходят за пределы задания",
	"Select part of the series":                                    "Выберите часть серии",
	"Select payment method":                                        "Укажите способ оплаты",
	"Select transaction type":                                      "Выберите тип операции",
	"Set not found":                                                "Набор не найден",
	"Settings not found":                                           "Настройки не найдены",
	"Sign in":                                                      "Войти",
	"Student or tasks unavailable":                                 "Ученик или задания недоступны",
	"Submission not found":                                         "Сданная работа не найдена",
	"This invitation is invalid or has been used. Ask your teacher for a new link.": "Приглашение недействительно или уже использовано. Попросите преподавателя выдать новую ссылку",
	"This local time does not exist":                                                "Не существует такого местного времени",
	"Time falls within a clock change":                                              "Время попало на перевод часов",
	"Unknown operation":                                                             "Неизвестная операция",
	"Unknown subject":                                                               "Неизвестный предмет",
	"You cannot disable your own account":                                           "Нельзя отключить свой аккаунт",
	"Your account is already linked to another record with this teacher. Contact your teacher.": "Ваш аккаунт уже привязан к другой карточке этого преподавателя. Свяжитесь с преподавателем",
	"Check the public name, subject, introduction and lesson details.":                          "Проверьте имя, предмет, описание и условия занятий.",
	"DeepSeek is temporarily unavailable":                                                       "DeepSeek временно недоступен",
	"DeepSeek rejected the request. Check settings API.":                                        "DeepSeek отклонил запрос. Проверьте настройки API.",
	"DeepSeek returned an incomplete draft":                                                     "DeepSeek вернул неполный черновик",
	"DeepSeek returned an invalid draft":                                                        "Неверный формат ответа DeepSeek",
	"Enter a Telegram username without a URL.":                                                  "Введите имя в Telegram без ссылки.",
	"Expected JSON":                                     "Ожидается JSON",
	"Meeting requires a link https://":                  "Ссылка на встречу должна начинаться с https://",
	"Supported formats include JPEG, PNG, WebP and GIF": "Допустимы JPEG, PNG, WebP и GIF",
	"That address is taken. Choose another.":            "Адрес занят. Выберите другой.",
	"To enable generation, set DEEPSEEK_API_KEY":        "Для генерации настройте DEEPSEEK_API_KEY",
	"Use 3–32 letters, numbers or hyphens. Start with a letter and end with a letter or number.": "Введите от 3 до 32 латинских букв, цифр или дефисов. Начните с буквы и завершите буквой или цифрой.",
	"Your page already has a permanent address. Reload settings.":                                "У страницы уже есть адрес. Обновите настройки.",
	"Request failed":                   "Не удалось выполнить запрос",
	"Unauthorized":                     "Войдите в аккаунт",
	"Forbidden":                        "Недостаточно прав",
	"Bad Request":                      "Некорректный запрос",
	"Not Found":                        "Не найдено",
	"Too Many Requests":                "Слишком много запросов",
	"Request Entity Too Large":         "Файл слишком большой",
	"Verify your email":                "Подтвердите адрес почты",
	"Set a new password":               "Задайте новый пароль",
	"This link expires in 30 minutes.": "Ссылка действует 30 минут.",
	"Ignore this email if you did not request it.": "Если вы не отправляли запрос, проигнорируйте письмо.",
}
