
export interface DateTimeResult {
  date: string;
  time: string;
  timezone: string;
  timestamp: string;
  utcOffset?: string;
}

export class InvalidTimezoneError extends Error {
  constructor(timezone: string) {
    super(`Invalid timezone: ${timezone}`);
    this.name = 'InvalidTimezoneError';
  }
}

class DateTimeService {
  /**
   * Validates if a given string is a valid IANA timezone identifier.
   */
  public isValidTimezone(timezone: string): boolean {
    if (
      !timezone ||
      typeof timezone !== 'string' ||
      timezone.trim().length === 0
    ) {
      return false;
    }

    try {
      Intl.DateTimeFormat(undefined, {
        timeZone: timezone.trim(),
      });
      return true;
    } catch (error) {
      if (error instanceof RangeError) {
        return false;
      }
      return false;
    }
  }

  /**
   * Retrieves current date and time information for a specified timezone.
   * Defaults to 'UTC' if no timezone is provided.
   */
  public getCurrentDateTime(timezoneInput?: string): DateTimeResult {
    const timezone =
      timezoneInput && timezoneInput.trim().length > 0
        ? timezoneInput.trim()
        : 'UTC';

    if (!this.isValidTimezone(timezone)) {
      throw new InvalidTimezoneError(timezone);
    }

    const now = new Date();

    // Format parts in target timezone.
    const formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });

    const parts = formatter.formatToParts(now);
    const dateParts: Record<string, string> = {};

    for (const part of parts) {
      if (part.type !== 'literal') {
        dateParts[part.type] = part.value;
      }
    }

    const date = `${dateParts.year}-${dateParts.month}-${dateParts.day}`;
    const time = `${dateParts.hour}:${dateParts.minute}:${dateParts.second}`;

    // Get timezone offset display if possible.
    let utcOffset: string | undefined;

    try {
      const offsetFormatter = new Intl.DateTimeFormat('en-US', {
        timeZone: timezone,
        timeZoneName: 'shortOffset',
      });

      const offsetParts = offsetFormatter.formatToParts(now);
      const tzPart = offsetParts.find(
        (part) => part.type === 'timeZoneName',
      );

      if (tzPart) {
        utcOffset = tzPart.value;
      }
    } catch {
      utcOffset = undefined;
    }

    return {
      date,
      time,
      timezone,
      timestamp: now.toISOString(),
      ...(utcOffset ? { utcOffset } : {}),
    };
  }
}

export const dateTimeService = new DateTimeService();
